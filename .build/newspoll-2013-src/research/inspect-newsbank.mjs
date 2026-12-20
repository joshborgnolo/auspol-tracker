#!/usr/bin/env node
// Read a bounded NewsBank result/document page through the user's live Chrome.
// No cookies, credentials, browser storage or settings are accessed or changed.
import { execFileSync } from "node:child_process";

const url = process.argv[2];
if (!url || !/^https:\/\/infoweb-newsbank-com\.ezproxy\.sl\.nsw\.gov\.au\//.test(url)) {
  console.error("usage: node inspect-newsbank.mjs <bounded-newsbank-url>");
  process.exit(2);
}
const SCRIPT = String.raw`
on run argv
  set theUrl to item 1 of argv
  tell application "Google Chrome"
    launch
    set madeWindow to false
    if (count of windows) is 0 then
      set w to make new window with properties {URL:theUrl}
      set madeWindow to true
      set tabRef to active tab of w
    else
      set w to front window
      set tabRef to make new tab at end of tabs of window id (id of w) with properties {URL:theUrl}
    end if
    set waited to 0
    repeat while waited < 25
      delay 1
      set waited to waited + 1
      set rs to ""
      try
        set rs to execute tabRef javascript "document.readyState"
      end try
      if rs is "complete" then exit repeat
    end repeat
    delay 4
    set js to "JSON.stringify({url:location.href,title:document.title,text:document.body.innerText,links:[...document.querySelectorAll('a')].filter(a=>/explore.(document|search)/.test(a.href)||/docref=/.test(a.href)).map(a=>({text:(a.innerText||'').trim(),href:a.href})),buttons:[...document.querySelectorAll('button')].map(b=>({text:(b.innerText||'').trim(),label:b.getAttribute('aria-label')}))})"
    set answer to execute tabRef javascript js
    try
      if madeWindow then
        close w
      else
        close tabRef
      end if
    end try
    return answer
  end tell
end run
`;
try {
  const out = execFileSync("osascript", ["-e", SCRIPT, url], {
    encoding: "utf8", timeout: 90000, maxBuffer: 8 * 1024 * 1024,
  });
  if (process.argv.includes("--brief")) {
    const page = JSON.parse(out);
    const seen = new Set();
    const documents = page.links.filter((link) => !link.text.startsWith("...") && link.text.length > 10 && !seen.has(link.href) && seen.add(link.href));
    process.stdout.write(JSON.stringify({ title: page.title, text: page.text.slice(0, 3000), documents }, null, 2) + "\n");
  } else {
    process.stdout.write(out);
  }
} catch (error) {
  console.error("inspect-newsbank: " + [error?.stderr, error?.message].filter(Boolean).join(" ").replace(/\s+/g, " ").slice(0, 1200));
  process.exit(1);
}
