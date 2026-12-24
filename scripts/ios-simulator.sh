# shellcheck shell=bash
# Which iPhone simulator the iOS tests run on, sourced by scripts/ios-unit-tests.sh and
# scripts/e2e-ios.sh.

# Prints the UDID, the device type and the runtime of the first iPhone of the newest iOS installed,
# separated by spaces, and its name on the standard error. Fails when there is none.
newest_iphone() {
  xcrun simctl list devices available --json | node -e '
    const { devices } = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const version = (runtime) => (runtime.match(/iOS-([\d-]+)$/)?.[1] ?? "").split("-").map(Number);
    const newer = (a, b) => {
      const [x, y] = [version(a), version(b)];
      for (let i = 0; i < Math.max(x.length, y.length); i++) {
        if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0);
      }
      return 0;
    };
    for (const runtime of Object.keys(devices).filter((key) => /\.iOS-/.test(key)).sort(newer)) {
      const phone = devices[runtime].find((device) => device.isAvailable && device.name.startsWith("iPhone"));
      if (phone) {
        console.log(phone.udid + " " + phone.deviceTypeIdentifier + " " + runtime);
        console.error("Simulator: " + phone.name + ", " + runtime.replace(/^.*\.iOS-/, "iOS ").replace(/-/g, "."));
        process.exit(0);
      }
    }
    process.exit(1);
  '
}
