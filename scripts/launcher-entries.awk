# Reads `aapt2 dump xmltree --file AndroidManifest.xml` and prints each activity or activity alias
# that the launcher shows, one with a MAIN action and a LAUNCHER category in the same intent
# filter, as "<name> <enabled>". An activity is enabled unless it says otherwise.
function flush() {
  if (inside && launcher) print name, enabled
  inside = 0; launcher = 0; name = ""; enabled = "true"; filter = -1; main = 0; category = 0
}
function value(line, attribute) {
  sub(".*:" attribute "=", "", line)
  if (line ~ /^"/) {
    sub(/^"/, "", line)
    sub(/".*/, "", line)
  } else {
    sub(/ .*/, "", line)
  }
  return line
}
{ match($0, /^ */); indent = RLENGTH }
inside && filter >= 0 && indent <= filter { if (main && category) launcher = 1; filter = -1; main = 0; category = 0 }
inside && indent <= depth { flush() }
/^ *E: (activity|activity-alias) / { flush(); inside = 1; depth = indent; next }
inside && indent == depth + 2 && /:name\(0x01010003\)=/ { name = value($0, "name\\(0x01010003\\)") }
inside && indent == depth + 2 && /:enabled\(0x0101000e\)=/ { enabled = value($0, "enabled\\(0x0101000e\\)") }
inside && /^ *E: intent-filter / { filter = indent; next }
inside && filter >= 0 && /:name\(0x01010003\)="android\.intent\.action\.MAIN"/ { main = 1 }
inside && filter >= 0 && /:name\(0x01010003\)="android\.intent\.category\.LAUNCHER"/ { category = 1 }
END { if (inside && filter >= 0 && main && category) launcher = 1; flush() }
