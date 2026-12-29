import FamilyControls
import SwiftUI
import UIKit

// The words around Apple's picker, in the language of flust.
struct PickerWords {
  let title: String
  let cancel: String
  let done: String

  // By the names JavaScript gives.
  init(_ words: [String: String]) {
    title = words["title"] ?? ""
    cancel = words["cancel"] ?? ""
    done = words["done"] ?? ""
  }
}

// Ends once, with whichever of its endings comes first: the others do nothing.
final class OneEnding<Value> {
  private var end: ((Value) -> Void)?

  init(_ end: @escaping (Value) -> Void) { self.end = end }

  func callAsFunction(_ value: Value) {
    let end = self.end
    self.end = nil
    end?(value)
  }
}

enum PickerEnding {
  case chosen(FamilyActivitySelection)
  // Cancelled, closed by flust or gone by itself.
  case left
  // UIKit did not show it.
  case refused
}

// Apple's picker is a view with no button of its own.
struct AppPickerView: View {
  @State var selection: FamilyActivitySelection
  let words: PickerWords
  let onCancel: () -> Void
  let onDone: (FamilyActivitySelection) -> Void

  var body: some View {
    NavigationStack {
      FamilyActivityPicker(selection: $selection)
        .navigationTitle(words.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .cancellationAction) {
            Button(words.cancel) { onCancel() }
          }
          ToolbarItem(placement: .confirmationAction) {
            Button(words.done) { onDone(selection) }
          }
        }
    }
  }
}

// One showing of the picker. The person cannot swipe it away: a choice would be lost without a word.
final class AppPickerSheet: UIHostingController<AppPickerView> {
  private let ending: OneEnding<PickerEnding>
  // Closed by flust, or given up for want of showing in time: closed again if it shows after all.
  private var closing = false

  init(
    selection: FamilyActivitySelection, words: PickerWords, ending: OneEnding<PickerEnding>
  ) {
    self.ending = ending
    super.init(
      rootView: AppPickerView(
        selection: selection, words: words, onCancel: { ending(.left) },
        onDone: { ending(.chosen($0)) }))
    isModalInPresentation = true
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) {
    fatalError("Not used")
  }

  var isThere: Bool {
    presentingViewController != nil || viewIfLoaded?.window != nil || isBeingPresented
  }

  // Hidden first, so that it cannot be used should UIKit refuse to close it, as while it opens.
  func close(ending last: PickerEnding) {
    closing = true
    viewIfLoaded?.isHidden = true
    presentingViewController?.dismiss(animated: false)
    ending(last)
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    guard closing else { return }
    view.isHidden = true
    dismiss(animated: false)
  }

  // Covered by a screen of the picker itself, it is still there.
  override func viewDidDisappear(_ animated: Bool) {
    super.viewDidDisappear(animated)
    DispatchQueue.main.async { [weak self] in
      guard let self, !self.isThere else { return }
      self.ending(.left)
    }
  }
}

// Shows the picker over the screen in front, one at a time.
@MainActor
final class AppPicker {
  // A dialog of the system may still be closing when the picker is asked for, such as the one that
  // gives the access: UIKit then refuses to present, without a word. It is tried again for a few
  // seconds.
  private static let attempts = 30
  private static let pause: UInt64 = 100_000_000

  private var busy = false
  private var closed = false
  private var sheet: AppPickerSheet?

  nonisolated init() {}

  // Nil when the person cancels or flust closes the picker.
  func choose(
    from held: BlockedItems, words: PickerWords, over front: () -> UIViewController?
  ) async throws -> BlockedItems? {
    guard !busy else { throw FilterFailure.unavailable }
    busy = true
    closed = false
    defer { busy = false }
    // Values that Apple no longer reads leave nothing chosen: the person chooses again.
    let selection = (try? held.selection()) ?? FamilyActivitySelection()
    for _ in 0..<Self.attempts {
      if closed { return nil }
      if let presenter = front(), presenter.presentedViewController == nil,
        !presenter.isBeingDismissed
      {
        switch await show(selection, words: words, over: presenter) {
        case .chosen(let chosen):
          // Ended as it was opened: nothing was changed, even if what is held could not be shown.
          if chosen == selection { return held }
          return try BlockedItems(chosen, known: held)
        case .left: return nil
        case .refused: break
        }
      }
      try? await Task.sleep(nanoseconds: Self.pause)
    }
    throw FilterFailure.unavailable
  }

  // Called when flust locks: the picker would stay usable over the lock screen.
  func close() {
    closed = true
    sheet?.close(ending: .left)
  }

  private func show(
    _ selection: FamilyActivitySelection, words: PickerWords, over presenter: UIViewController
  ) async -> PickerEnding {
    let ending: PickerEnding = await withCheckedContinuation { continuation in
      let sheet = AppPickerSheet(
        selection: selection, words: words,
        ending: OneEnding { continuation.resume(returning: $0) })
      self.sheet = sheet
      presenter.present(sheet, animated: true)
      // Refused without a word: a new one is made for the next try.
      Task { @MainActor in
        try? await Task.sleep(nanoseconds: Self.pause)
        if !sheet.isThere { sheet.close(ending: .refused) }
      }
    }
    if let shown = sheet, shown.presentingViewController != nil, !shown.isBeingDismissed {
      shown.dismiss(animated: true)
    }
    sheet = nil
    return ending
  }
}
