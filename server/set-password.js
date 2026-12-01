// Sets the admin password. Run: node server/set-password.js   (--if-missing: only when none is set)
const { MIN_PASSWORD, hasPassword, setPassword } = require("./db.js");

function ask(question) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    stdout.write(question);
    let text = "";
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          stdin.off("data", onData);
          stdin.setRawMode(false);
          stdin.pause();
          stdout.write("\n");
          return resolve(text);
        }
        if (ch === "\u0003") process.exit(1); // Ctrl+C
        if (ch === "\b" || ch === "\u007f") {
          if (text) { text = text.slice(0, -1); stdout.write("\b \b"); }
        } else if (ch >= " ") { text += ch; stdout.write("*"); }
      }
    };
    stdin.on("data", onData);
  });
}

(async () => {
  if (process.argv.includes("--if-missing") && (await hasPassword())) process.exit(0);
  if (!process.stdin.isTTY) {
    console.error("Run this in a normal terminal window so the password can be typed privately.");
    process.exit(1);
  }
  console.log(`\nBay & Bloor admin: choose a password (at least ${MIN_PASSWORD} characters)\n`);
  for (;;) {
    const first = await ask("New password:    ");
    if (first.length < MIN_PASSWORD) { console.log(`Too short. Use at least ${MIN_PASSWORD} characters.\n`); continue; }
    if (first.length > 200) { console.log("Too long. Use 200 characters or fewer.\n"); continue; }
    if (first !== (await ask("Type it again:   "))) { console.log("They don't match. Try again.\n"); continue; }
    await setPassword(first);
    console.log("\nPassword saved.\n");
    process.exit(0);
  }
})();
