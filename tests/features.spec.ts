import { expect, test, type Page } from "@playwright/test";

async function skipSetup(p: Page, url = "/") {
  await p.goto("/guides/");
  await p.evaluate(() => { localStorage.setItem("brewcard.setupDone", "1"); localStorage.setItem("brewcard.grinder", "c3s"); localStorage.setItem("brewcard.roast", "medium"); });
  await p.goto(url);
}
const isoDaysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };

test("every recipe card has an illustration", async ({ page: p }) => {
  await skipSetup(p);
  const cards = p.locator("#cards li");
  await expect(cards.first()).toBeVisible();
  const n = await cards.count();
  expect(await p.locator("#cards li .c-ic svg").count()).toBe(n);
  await p.goto("/recipes/affogato/");
  await expect(p.locator(".console-head .head-art .recipe-art svg")).toBeVisible();
  // tapping the picture opens it with every part named
  await p.click(".console-head .head-art");
  const dlg = p.locator("dialog.artdlg");
  await expect(dlg).toBeVisible();
  await expect(dlg.locator(".art-open")).toContainText("Vanilla ice cream");
  await p.keyboard.press("Escape");
  await expect(dlg).toBeHidden();
  await expect(p.locator(".console-head .head-art")).toBeFocused();
});

test("favourites appear on the shelf and on cards", async ({ page: p }) => {
  await skipSetup(p, "/recipes/latte/");
  await p.click("#favBtn");
  await expect(p.locator("#favBtn")).toHaveAttribute("aria-pressed", "true");
  await p.goto("/");
  await expect(p.locator(".shelf")).toContainText("Caffè Latte");
  await p.fill("#q", "latte");
  await expect(p.locator("#cards li", { hasText: "Caffè Latte" }).locator(".c-fav")).toBeVisible();
  await expect(p.locator(".shelf")).toBeHidden(); // the shelf steps aside while you search
  await p.reload();
  await expect(p.locator(".shelf")).toContainText("Caffè Latte"); // favourites persist
});

test("the chamber clock and brew line follow the timer, and a finished brew asks for a rating", async ({ page: p }) => {
  await p.clock.install();
  await skipSetup(p, "/recipes/my-espresso/");
  await p.clock.runFor(500);
  const clock = p.locator("#clock canvas"), line = p.locator("#timeline canvas");
  await expect(clock).toBeVisible();
  await expect(line).toBeVisible();
  await expect(clock).toHaveAttribute("data-phase", "ready");
  const before = await clock.screenshot();
  await p.click("#go");
  await p.clock.runFor(2000);
  await expect(clock).toHaveAttribute("data-phase", "pour");
  await expect(line).toHaveAttribute("data-phase", "pour");
  expect((await clock.screenshot()).equals(before)).toBe(false); // the drawing moved on
  await p.clock.runFor(70_000);
  await expect(clock).toHaveAttribute("data-phase", "press");
  await p.clock.runFor(40_000);
  await expect(clock).toHaveAttribute("data-phase", "done");
  await expect(p.locator("#badge")).toHaveText("Done");
  await expect(p.locator("#rate")).toHaveAttribute("open", "");
  await p.goto("/");
  await expect(p.locator("#brewAgain")).toContainText("Espresso-Style Concentrate");
});

test("inverted brew: the whole flow end to end, with the flip", async ({ page: p }) => {
  await p.clock.install();
  await skipSetup(p, "/recipes/my-everyday/");
  await p.clock.runFor(500);
  await p.click("#oInv");
  const clock = p.locator("#clock canvas");
  // pour 15 · settle 15 · stir 5 · steep 55 · flip 10 · press 30 = 2:10
  await expect(clock).toHaveAttribute("data-left", "15");
  await p.click("#go");
  const at = async (sec: number, phase: string, left?: string) => {
    await p.clock.runFor(sec * 1000);
    await expect(clock).toHaveAttribute("data-phase", phase);
    if (left) await expect(clock).toHaveAttribute("data-left", left);
  };
  await at(5, "pour", "10");
  await at(15, "wait");                 // 0:20, settling
  await at(12, "stir");                 // 0:32
  await at(20, "wait");                 // 0:52, steeping
  await expect(p.locator("#now")).toHaveText("Steep");
  await at(40, "flip");                 // 1:32
  const midFlip = await clock.screenshot();
  await p.clock.runFor(7000);           // the brewer turns over in the last part of the flip
  expect((await clock.screenshot()).equals(midFlip)).toBe(false);
  await at(5, "press");                 // 1:44
  // pause holds the drawing still
  await p.click("#go");
  const paused = await clock.screenshot();
  await p.clock.runFor(5000);
  expect((await clock.screenshot()).equals(paused)).toBe(true);
  await expect(p.locator("#badge")).toContainText("Paused");
  await p.click("#go");
  await at(30, "done", "0");
  await expect(p.locator("#timeline canvas")).toHaveAttribute("data-phase", "done");
});

test("rate & dial in gives a fix and can apply it", async ({ page: p }) => {
  await skipSetup(p, "/recipes/my-everyday/");
  const grind = async () => Number((await p.locator("#rSpecs div").first().locator("dd").innerText()).split(/\s/)[0]);
  const before = await grind();
  await p.locator("#rate summary").click();
  await p.locator('.rate-opt:has(input[value="sour"])').click();
  await p.locator('.rate-opt:has(input[value="right"])').click();
  await p.getByRole("button", { name: "Save & get a tip" }).click();
  await expect(p.locator(".rate-result")).toContainText("finer");
  await p.getByRole("button", { name: /finer next time/ }).click();
  await expect(p.locator(".rate-applied")).toBeVisible();
  expect(await grind()).toBe(before - 1);
  await expect(p.locator("#rSpecs")).toContainText("dialled finer");
  await expect(p.locator(".rate-log li")).toHaveCount(1);
  await p.reload();
  expect(await grind()).toBe(before - 1);
  await expect(p.locator(".rate-last")).toContainText("sour");
});

/** Open setup → Add a bag → the typing path (the scan option only shows when scanning is configured). */
async function addBagByTyping(p: Page) {
  await p.click("#setupBtn");
  await p.getByRole("button", { name: "+ Add a bag" }).click();
  if (await p.locator("#bfType").count()) await p.click("#bfType");
  await expect(p.locator("#bfName")).toBeVisible();
}

test("saved bean bags show rest status and drive roast & flavour", async ({ page: p }) => {
  await skipSetup(p);
  await addBagByTyping(p);
  await p.fill("#bfName", "Yelnoorkhan");
  await p.fill("#bfNotes", "blueberry, red wine, jasmine");
  await p.keyboard.press("Enter");
  await expect(p.locator("#bfFamily")).toHaveText("Fruity");
  await expect(p.locator("#bfSave")).toBeDisabled(); // no roast yet
  await p.locator('#bfRoast input[value="medlight"]').check({ force: true });
  await p.fill("#bfRoasted", isoDaysAgo(3));
  await p.click("#bfSave");
  await expect(p.locator(".toast")).toContainText("Bag saved");
  await expect(p.locator(".mb-tag.bean")).toContainText("Yelnoorkhan");
  await expect(p.locator(".mb-tag.bean")).toContainText("ready in");
  expect(await p.evaluate(() => localStorage.getItem("brewcard.roast"))).toBe("medlight");
  expect(await p.evaluate(() => localStorage.getItem("brewcard.flavour"))).toBe("fruity");
  await p.goto("/recipes/my-bypass/");
  await expect(p.locator("#warnBar")).toContainText("still resting");
  // a second, rested bag: saving it switches roast and flavour; Undo puts the first one back
  await addBagByTyping(p);
  await p.fill("#bfName", "Truffle Twilight");
  await p.fill("#bfNotes", "dark chocolate, smoky,");
  await p.locator('#bfRoast input[value="dark"]').check({ force: true });
  await p.fill("#bfRoasted", isoDaysAgo(12));
  await p.click("#bfSave");
  expect(await p.evaluate(() => localStorage.getItem("brewcard.roast"))).toBe("dark");
  expect(await p.evaluate(() => localStorage.getItem("brewcard.flavour"))).toBe("chocolate");
  await p.locator(".toast").getByRole("button", { name: "Undo" }).click();
  expect(await p.evaluate(() => localStorage.getItem("brewcard.roast"))).toBe("medlight");
  await addBagByTyping(p);
  await p.fill("#bfName", "Truffle Twilight");
  await p.fill("#bfNotes", "dark chocolate,");
  await p.locator('#bfRoast input[value="dark"]').check({ force: true });
  await p.click("#bfSave");
  // switching back to the first bag in setup switches roast and flavour with it
  await p.click("#setupBtn");
  await expect(p.locator(".bag-row")).toHaveCount(2);
  await expect(p.locator(".bag-row").first()).toContainText("Resting");
  await p.locator('.bag-row input[type="radio"]').first().check({ force: true });
  await p.click("#suSave");
  expect(await p.evaluate(() => localStorage.getItem("brewcard.roast"))).toBe("medlight");
  expect(await p.evaluate(() => localStorage.getItem("brewcard.flavour"))).toBe("fruity");
});

test("typing the bag's notes picks the taste family and explains it", async ({ page: p }) => {
  await skipSetup(p);
  await addBagByTyping(p);
  // pasted the way the bag prints it, with "I" between notes
  await p.fill("#bfNotes", "BROWN SUGAR I ROASTED ALMOND I RAISIN,");
  await expect(p.locator(".bf-chips li")).toHaveCount(3);
  await expect(p.locator("#bfFamily")).toHaveText("Caramel & sweet");
  await expect(p.locator(".bf-why")).toContainText("Nutty");
  // suggestions while typing
  await p.fill("#bfNotes", "rasp");
  await p.locator(".bf-ideas").getByRole("button", { name: "raspberry" }).click();
  await expect(p.locator(".bf-chips li")).toHaveCount(4);
  // overriding the family by hand
  await p.click(".bf-change");
  await p.locator('.bf-pick input[value="nutty"]').check({ force: true });
  await expect(p.locator("#bfFamily")).toHaveText("Nutty");
});

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("scanning a bag reads it on the phone: a sideways label fills the form to check", async ({ page: p }) => {
  test.setTimeout(150_000);
  await skipSetup(p);
  await p.click("#setupBtn");
  await p.getByRole("button", { name: "+ Add a bag" }).click();
  await expect(p.locator("#bfScan")).toBeVisible();
  await expect(p.locator(".bf-choose")).toContainText("photo never leaves it");
  const sent: string[] = [];
  p.on("request", (r) => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith("http://127.0.0.1")) sent.push(u); });
  await p.setInputFiles("#bfFile", `${__dirname}/fixtures/bag-kalledevarapura.jpg`);
  await expect(p.locator(".bf-steps")).toContainText("first time only");
  await expect(p.locator("#bfTitle")).toHaveText("Check what we read", { timeout: 120_000 });
  await expect(p.locator("#bfName")).toHaveValue("Kalledevarapura Estate");
  await expect(p.locator(".bf-chips li")).toHaveText(["brown sugar", "roasted almond", "raisin"]);
  await expect(p.locator("#bfFamily")).toHaveText("Caramel & sweet");
  await expect(p.locator('#bfRoast input[value="medium"]')).toBeChecked();
  // 05-10-2026 could be either way round: asked, not guessed
  await expect(p.locator(".bf-ask")).toBeVisible();
  await p.locator(".bf-ask button.yes").click();
  await expect(p.locator("#bfRoasted")).toHaveValue("2026-10-05");
  await p.click("#bfSave");
  expect(await p.evaluate(() => localStorage.getItem("brewcard.flavour"))).toBe("caramel");
  await expect(p.locator(".mb-tag.bean")).toContainText("Kalledevarapura");
  expect(sent, "the photo and the reader stay on this site").toEqual([]);
});

test("a photo that isn't a label: nothing saved, and typing is one tap away", async ({ page: p }) => {
  test.setTimeout(150_000);
  await skipSetup(p);
  await p.click("#setupBtn");
  await p.getByRole("button", { name: "+ Add a bag" }).click();
  await p.setInputFiles("#bfFile", { name: "blank.png", mimeType: "image/png", buffer: PNG });
  await expect(p.locator(".bf-err")).toContainText("couldn't read the label", { timeout: 120_000 });
  await p.locator(".sheet-f").getByRole("button", { name: "Type it in" }).click();
  await expect(p.locator("#bfTitle")).toHaveText("Type it in");
  await expect(p.locator(".bf-livetext")).toBeVisible();
});

test("French press, V60 and instant: filters, gram targets that follow the dose, and their own clocks", async ({ page: p }) => {
  await p.clock.install();
  await skipSetup(p, "/");
  // the brewer filter finds each brewer's recipes, and the coffee drinks they can make
  await p.setViewportSize({ width: 1280, height: 900 });
  const titles = () => p.locator("#cards .c-title").allTextContents();
  await p.click("label:has(#d-brewer-frenchpress)");
  await expect.poll(titles).toEqual(expect.arrayContaining(["French Press", "Café au Lait"]));
  await p.click("label:has(#d-brewer-frenchpress)");
  await p.click("label:has(#d-brewer-v60)");
  await expect.poll(titles).toEqual(expect.arrayContaining(["V60 One Cup", "4:6 Method"]));
  await p.click("label:has(#d-brewer-v60)");
  await p.click("label:has(#d-brewer-instant)");
  await expect.poll(async () => (await titles()).sort()).toEqual(["Beaten Coffee", "Dalgona Coffee", "Instant, Done Right"]);

  // V60: the pours are gram targets on the scale, and they follow the dose
  await p.goto("/recipes/my-v60/");
  await p.clock.runFor(500);
  await expect(p.locator("#step-3 .lbl")).toHaveText("Pour to 100 g");
  await expect(p.locator("#step-9 .lbl")).toHaveText("Pour to 250 g");
  await p.click("#doseUp");
  await expect(p.locator("#step-9 .lbl")).toHaveText("Pour to 267 g");
  await p.click("#doseDown");
  await expect(p.locator("#warnBar")).toHaveCount(0); // no AeroPress chamber warning here
  const clock = p.locator("#clock canvas");
  await p.click("#go");
  await p.clock.runFor(2000);
  await expect(clock).toHaveAttribute("data-phase", "pour");
  await expect(p.locator("#badge")).toHaveText("Pour");
  await p.clock.fastForward(20_000); await p.clock.runFor(200);
  await expect(p.locator("#badge")).toHaveText("Bloom");
  await p.clock.fastForward(170_000); await p.clock.runFor(200);
  await expect(clock).toHaveAttribute("data-phase", "done");
  await p.keyboard.press("Escape");

  // French press: break, skim and settle, then the plunger only goes to the surface
  await p.goto("/recipes/my-frenchpress/");
  await p.clock.runFor(500);
  await expect(p.locator("#upnext")).toContainText("Press on the scale");
  await p.click("#go");
  await p.clock.fastForward(242_000); await p.clock.runFor(200);
  await expect(p.locator("#badge")).toHaveText("Break");
  await p.clock.fastForward(30_000); await p.clock.runFor(200);
  await expect(p.locator("#badge")).toHaveText("Skim");
  await p.clock.fastForward(30_000); await p.clock.runFor(200);
  await expect(p.locator("#badge")).toHaveText("Settle");
  await p.clock.fastForward(300_000); await p.clock.runFor(200);
  await expect(p.locator("#now")).toHaveText("Plunger to the surface, then pour");
  await p.clock.fastForward(30_000); await p.clock.runFor(200);
  await expect(clock).toHaveAttribute("data-phase", "done");
});

test("all of a bag's notes count: recipes that suit two of its tastes say so and rank higher", async ({ page: p }) => {
  await p.goto("/guides/");
  await p.evaluate(() => {
    localStorage.setItem("brewcard.setupDone", "1"); localStorage.setItem("brewcard.grinder", "c3s");
    localStorage.setItem("brewcard.roast", "light"); localStorage.setItem("brewcard.flavour", "citrus");
    localStorage.setItem("brewcard.beans", JSON.stringify([{ id: "k1", name: "Kerehaklu Estate", roast: "light", flavour: "citrus", notes: ["mosambi", "toffee", "green grape"] }]));
    localStorage.setItem("brewcard.activeBean", "k1");
  });
  await p.goto("/");
  // the headline taste, and the bag's other tastes beside it
  await expect(p.locator(".mb-tag.also")).toHaveText(/also\s*caramel\s*fruity/);
  const card = (name: string) => p.locator("#cards li").filter({ has: p.locator(".c-title", { hasText: new RegExp(`^${name}$`) }) });
  await expect(card("Bypass Brew").locator(".mbadge")).toHaveText("Roast match · citrus + caramel");
  // fitting all three tastes puts it near the top, ahead of methods that only fit the citrus
  const titles = await p.locator("#cards .c-title").allTextContents();
  expect(titles.slice(0, 5)).toContain("Bypass Brew");
  // on the recipe: every one of the bag's tastes lights up
  await p.goto("/recipes/my-46/");
  await expect(p.locator("#rPair .fltag.on")).toHaveCount(3);
  await expect(p.locator("#rPair .match.yes")).toContainText("A good match for your citrus bean, and its");
  // the bag form says the other notes count too
  await p.click("#setupBtn");
  await p.locator(".bag-acts").getByRole("button", { name: /Edit/ }).first().click();
  await expect(p.locator("#bfAlso")).toContainText("caramel & sweet and fruity notes count too");
});

test("spoken cues: the most natural voice by default, phrased like a person, and a voice picker", async ({ page: p }) => {
  await p.addInitScript(() => {
    const said: string[] = [];
    (window as unknown as { __said: string[] }).__said = said;
    const voices = [
      { name: "Samantha", lang: "en-US", voiceURI: "samantha", localService: true, default: true },
      { name: "Eddy (English (US))", lang: "en-US", voiceURI: "eddy", localService: true, default: false },
      { name: "Rishi", lang: "en-IN", voiceURI: "rishi", localService: true, default: false },
      { name: "Ava (Premium)", lang: "en-US", voiceURI: "ava", localService: true, default: false },
      { name: "Thomas", lang: "fr-FR", voiceURI: "thomas", localService: true, default: false },
    ];
    const fake = { speaking: false, pending: false, getVoices: () => voices, cancel() {}, speak(u: { text: string; voice: { name: string } | null }) { said.push((u.voice?.name ?? "-") + "|" + u.text); },
      addEventListener() {}, removeEventListener() {} };
    Object.defineProperty(window, "speechSynthesis", { value: fake, configurable: true });
    (window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class { text: string; constructor(t: string) { this.text = t; } };
  });
  await p.clock.install();
  await skipSetup(p, "/recipes/my-frenchpress/");
  await p.clock.runFor(500);
  const sel = p.locator("#voicePick select");
  await expect(sel.locator("option")).toHaveText(["Ava (Premium) · en-US", "Samantha · en-US", "Rishi · en-IN"]); // the novelty voice is left out
  await expect(sel).toHaveValue("ava");
  await p.click("#go");
  await p.clock.runFor(1000);
  const said = () => p.evaluate(() => (window as unknown as { __said: string[] }).__said);
  expect((await said())[0]).toBe("Ava (Premium)|Pour all the water, 10 seconds.");
  await p.clock.fastForward(12_000); await p.clock.runFor(1200);
  expect((await said()).at(-1)).toBe("Ava (Premium)|Steep, 3 minutes 50. Lid off, hands off.");
  await p.clock.fastForward(220_000); await p.clock.runFor(1500); // 4 s before the break
  expect((await said()).at(-1)).toBe("Ava (Premium)|Coming up: break the crust.");
  // picking another voice is remembered, and it says a sample in that voice
  await sel.selectOption("rishi");
  expect((await said()).at(-1)).toMatch(/^Rishi\|Pour to 100 grams/);
  expect(await p.evaluate(() => localStorage.getItem("brewcard.voicePick"))).toBe("rishi");
});

test("hands-free mode and voice toggle", async ({ page: p }) => {
  await skipSetup(p, "/recipes/my-clean/");
  await p.click("#handsFreeBtn");
  const hf = p.locator(".handsfree");
  await expect(hf).toBeVisible();
  const clock = hf.locator(".hf-clock canvas");
  await expect(clock).toBeVisible();
  await expect(clock).toHaveAttribute("data-phase", "ready");
  await hf.locator(".hf-go").click();
  await expect(hf.locator(".hf-go")).toHaveText("Pause");
  await expect(clock).toHaveAttribute("data-phase", "pour");
  await hf.getByRole("button", { name: /Voice/ }).click();
  expect(await p.evaluate(() => localStorage.getItem("brewcard.voice"))).toBe("0");
  await p.keyboard.press("Escape");
  await expect(hf).toHaveCount(0);
  await expect(p.locator("#go")).toHaveText("Pause"); // the brew keeps running
});

test("installable: manifest, icons and offline worker", async ({ page: p }) => {
  await skipSetup(p);
  const href = await p.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBe("/manifest.webmanifest");
  const res = await p.request.get(href!);
  const m = await res.json();
  expect(m.display).toBe("standalone");
  for (const icon of m.icons) expect((await p.request.get(icon.src)).ok()).toBe(true);
  const scope = await p.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(scope).toMatch(/\/$/);
});

test("the interface uses drawn icons, not emoji", async ({ page: p }) => {
  await skipSetup(p, "/");
  await p.evaluate(() => { localStorage.setItem("brewcard.flavour", "chocolate"); localStorage.setItem("brewcard.favs", JSON.stringify(["my-moka"])); });
  for (const url of ["/", "/recipes/my-moka/", "/recipes/my-everyday/", "/recipes/spanish-latte/", "/recipes/adler-original/", "/guides/"]) {
    await p.goto(url);
    await expect(p.locator("svg.ic").first()).toBeVisible();
    const text = await p.locator("body").innerText();
    expect(text.match(/\p{Extended_Pictographic}/gu), url).toBeNull();
  }
});

test("footer credits the builder with LinkedIn and Buy Me a Coffee", async ({ page: p }) => {
  await skipSetup(p);
  const credit = p.locator(".site-foot .credit");
  await expect(credit).toContainText("Built by Prateek Chouhan");
  await expect(credit.getByRole("link", { name: "LinkedIn" })).toHaveAttribute("href", "https://www.linkedin.com/in/prateek9144/");
  await expect(credit.getByRole("link", { name: "Buy me a coffee" })).toHaveAttribute("href", "https://buymeacoffee.com/prateek01");
});

test("first visit: French press + already ground → only what you can make, Start here, grind in words", async ({ page: p }) => {
  await p.goto("/");
  await expect(p.locator("#wH")).toHaveText(/the brewer you already own/);
  // nothing picked yet, so the Setup button doesn't claim a grinder or roast
  await expect(p.locator("#setupSum")).toHaveText("Not set yet");
  await expect(p.locator("#wNext")).toBeDisabled();
  await p.click('[data-brewer="frenchpress"]');
  await expect(p.locator('[data-brewer="frenchpress"]')).toHaveAttribute("aria-pressed", "true");
  await p.click("#wNext");
  await expect(p.locator("#wH")).toHaveText("How do you get your coffee?");
  await p.click("#wGround");
  await p.click("#wDone");
  const first = p.locator("#cards li").first();
  await expect(first).toContainText("French Press");
  await expect(first.locator(".pill.start")).toHaveText("Start here");
  await expect(p.locator("#active")).toContainText("French press");
  await expect(first.locator(".c-stats")).toContainText("coarse, like sea salt");
  await expect(p.locator("#cards .c-stats").filter({ hasText: /clicks/ })).toHaveCount(0);
  // collections with nothing for a French press are hidden, not shown as "0"
  await expect(p.locator('#colTrack input[value="champ"]')).toHaveCount(0);
  await expect(p.locator('#colTrack input[value="mine"]')).toHaveCount(1);
  // the picks are remembered, and the welcome doesn't come back
  await p.reload();
  await expect(p.locator("#cards li").first().locator(".pill.start")).toBeVisible();
  await expect(p.locator("#wH")).toHaveCount(0);
  // the recipe page: words, no clicks, and what to ask for when buying ground
  await p.goto("/recipes/my-frenchpress/");
  await expect(p.locator("#rSpecs")).toContainText("Coarse");
  await expect(p.locator("#rSpecs")).not.toContainText("clicks");
  await expect(p.locator("#rPrep")).toContainText("Ask for a coarse grind");
});

test("first visit: instant only asks nothing more", async ({ page: p }) => {
  await p.goto("/");
  await p.click('[data-brewer="instant"]');
  await p.click("#wNext");
  await expect(p.locator("#wH")).toHaveCount(0);
  await expect(p.locator("#cards li").first()).toContainText("Instant, Done Right");
  await expect(p.locator("#cards li").first().locator(".pill.start")).toBeVisible();
});

test("first visit: whole beans picks the grinder and keeps exact settings", async ({ page: p }) => {
  await p.goto("/");
  await p.click('[data-brewer="v60"]');
  await p.click("#wNext");
  await expect(p.locator("#wDone")).toBeDisabled();
  await p.click("#wBeans");
  await p.selectOption("#wGrinder", "c40");
  await p.click("#wDone");
  await expect(p.locator("#cards li").first()).toContainText("V60 One Cup");
  await expect(p.locator("#cards li").first().locator(".c-stats")).toContainText("clicks");
  await expect(p.locator("#setupSum")).toContainText("C40");
  expect(await p.evaluate(() => localStorage.getItem("brewcard.coffeeForm"))).toBe("beans");
});

test("first visit: just browsing shows everything, grind in words", async ({ page: p }) => {
  await p.goto("/");
  await p.click("#wBrowse");
  await expect(p.locator("#active")).toHaveCount(0);
  await expect(p.locator("#cards .pill.start")).toHaveCount(0);
  await expect(p.locator("#setupSum")).toContainText("Ground");
  await p.goto("/recipes/my-everyday/");
  await expect(p.locator("#rSpecs")).not.toContainText("clicks");
  // sour with ready-ground coffee: no "grind finer" button, a time/temperature fix instead
  await p.click("#rate summary");
  await p.locator('#rate input[value="sour"]').check({ force: true });
  await p.locator('#rate input[value="right"]').check({ force: true });
  await p.locator("#rate .rate-form button.primary").click();
  await expect(p.locator(".rate-result")).toContainText("steep 15–30 s longer");
  await expect(p.locator(".rate-result")).not.toContainText("step finer");
});

test("a shared recipe link opens the recipe, not the welcome", async ({ page: p }) => {
  await p.goto("/recipes/latte/");
  await expect(p.locator("#rName")).toHaveText(/Latte/);
  await expect(p.locator("#wH")).toHaveCount(0);
});

test("South Indian filter coffee is made in a South Indian filter", async ({ page: p }) => {
  await skipSetup(p, "/recipes/filter-kaapi/");
  await expect(p.locator(".basebtn").first()).toContainText("Filter Kaapi Decoction");
  await p.locator(".basebtn").first().click();
  await expect(p).toHaveURL(/\/recipes\/my-kaapi\/$/);
  await expect(p.locator("#rSpecs")).toContainText("18");
  await expect(p.locator("#stepList")).toContainText("don't press");
  await p.goto("/");
  await p.click('label:has(#d-brewer-southindian)');
  await expect(p.locator("#cards li").first()).toContainText("South Indian Filter Coffee");
  await expect(p.locator("#cards li").first().locator(".pill.start")).toBeVisible();
});

test("Brew again: the last brew sits on top of Recipes, one tap from brewing it", async ({ page: p }) => {
  await skipSetup(p, "/");
  await expect(p.locator("#brewAgain")).toHaveCount(0); // nothing brewed yet
  await p.evaluate(() => {
    const y = new Date(); y.setDate(y.getDate() - 1);
    localStorage.setItem("brewcard.recent", JSON.stringify([{ id: "my-bypass", at: y.toISOString() }, { id: "latte", at: "2026-01-01T08:00:00.000Z" }]));
  });
  await p.reload();
  const again = p.locator("#brewAgain");
  await expect(again).toContainText("Brew again: Bypass Brew");
  await expect(again).toContainText("Yesterday");
  await expect(p.locator(".shelf")).not.toContainText("Bypass Brew"); // not shown twice
  await expect(p.locator(".shelf")).toContainText("Latte");
  await p.fill("#q", "tonic");
  await expect(again).toHaveCount(0); // out of the way while searching
  await p.fill("#q", "");
  await again.click();
  await expect(p).toHaveURL(/\/recipes\/my-bypass\/$/);
});

test("Recipes greets you and shows a coffee of the day for the hour", async ({ page: p }) => {
  await p.clock.setFixedTime(new Date("2026-07-16T22:30:00"));
  await skipSetup(p, "/");
  await expect(p.locator("#recH")).toHaveText("Up late?");
  const cod = p.locator("#cod");
  await expect(cod).toHaveAttribute("data-part", "night");
  await expect(cod).toContainText("Cold Brew Concentrate");
  await expect(p.locator("#codGo")).toHaveText("Start tonight");
  // the pick is remembered so it isn't picked again tomorrow
  expect(await p.evaluate(() => localStorage.getItem("brewcard.dailyPicks"))).toContain("my-coldbrew");
  // out of the way while searching
  await p.fill("#q", "tonic");
  await expect(cod).toHaveCount(0);
  await p.fill("#q", "");
  await p.click("#codGo");
  await expect(p).toHaveURL(/\/recipes\/my-coldbrew\/$/);
});

test("house rules: share card, focus ring, no tiny text, no sideways scroll", async ({ browser }) => {
  for (const width of [320, 375, 1280]) {
    const p = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage();
    for (const path of ["/recipes/my-everyday/", "/guides/"]) {
      await p.goto(path);
      await expect(p.locator('meta[property="og:image"]')).toHaveAttribute("content", "https://brew-card.vercel.app/og.png");
      await expect(p.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
      expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
      const tiny = await p.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>("body *"))
        .filter((e) => !e.closest("svg,.sr-only") && e.getClientRects().length && Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent!.trim()))
        .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.className || e.tagName));
      expect(tiny, `${path} at ${width}`).toEqual([]);
    }
    await p.context().close();
  }
  const p = await (await browser.newContext()).newPage();
  expect((await p.request.get("/og.png")).ok()).toBeTruthy();
  await p.goto("/"); await p.getByText("Just browsing").click();
  await p.locator("#q").focus();
  expect(await p.locator("#q").evaluate((e) => getComputedStyle(e).outlineStyle)).toBe("solid");
});
