// A stand-in for the Anthropic API, for local e2e and screenshots of AI help (notes #428-#432).
// Answers /v1/messages with canned Saltmarch options picked by what the request asks for, and keeps
// every request at /_log so tests can check what the app sent. Not real model output.
// Run: node tests/e2e-local/fixtures/anthropic-standin.mjs (port ANTHROPIC_STANDIN_PORT, default 54420).
import http from "node:http";

const port = Number(process.env.ANTHROPIC_STANDIN_PORT ?? 54420);
const log = [];

const rel = {
  options: [
    { kind: "family", attitude: 1, from_side: "wife; suspects him of hiding salvage money", other_side: "husband; keeps the wreck ledger from her", since: "2 Seedtide 1189", note: "Corva married Aldric to unite their two houses after the Fog Years. She now believes his salvage fortune comes from wrecks he caused, and she will trade his ledger to anyone who can prove it." },
    { kind: "debt", attitude: -1, from_side: "owes him 2,000 gold for her sister's ransom", other_side: "holds her debt and uses it to keep her quiet", since: "Emberfall 1201", note: "Aldric paid smugglers to return Corva's sister Lisette, then never let Corva forget it. If the party clears the debt, Corva tells them where the Gannet really sank." },
    { kind: "rivalry", attitude: -2, from_side: "rival for control of House Fenmoor", other_side: "the heir he can't disinherit", since: "14 Thawmonth 1198", note: "Old Lord Bastian's will splits the house between them, and neither can sell salvage rights without the other. Each will pay the party to find the other's secrets before Lamp Night." },
  ],
};
const rumors = [
  "My cousin swears the man who climbed down Lanternrock cliff wore Fenmoor green | true",
  "Captain Orrin Galt has been diving the Sunken Chapel for treasure to pay his drinking debts | partly",
  "The Tide Guild put the lamp out themselves, to give the wrecks a cause to strike on Lamp Night | false",
];
const handouts = [
  "Fenmoor invites them to dinner and asks them to come unarmed\n---\nTo the brave friends of Brinehold,\n\nLord Aldric Fenmoor requests the pleasure of your company at dinner, the 14th of Greywater, at the eighth bell. Leave your steel at the gate; my house keeps the peace.\n\n— A. F.",
  "Fenmoor offers a reward to find who robbed the chapel altar\n---\nTo the brave friends of Brinehold,\n\nSomeone has taken the bell-rope key from the Sunken Chapel. Find the thief before Lamp Night and House Fenmoor pays fifty gold, no questions about the means.\n\n— A. F.",
  "Corva, not Aldric, writes secretly: meet her at the lighthouse\n---\nTo the brave friends of Brinehold,\n\nMy husband's invitation is a trap for your questions. Come to the lighthouse stair at the sixth bell instead. Bring the ledger page if you have it.\n\n— C. F.",
];
const tables = [
  "The Salted Hook: smoked eel and harbor gossip; the owner weighs coins, not fish\nGreywater Glassworks: lantern glass in sea-green; one pane shows the old lighthouse\nMother Ashby's Pots: tar and caulk for boats; she knows every hull in the harbor\nThe Drowned Bell: secondhand bells and chimes; one rings by itself at low tide\nTidewater Ropes: Tide Guild rope, black and tarred; strike notices nailed to the post\nPell's Eel Barrel: live eels by the pail; Old Pell pays extra for news of the chapel\nLanternwick & Daughters: candles and lamp oil; sells to the lighthouse keeper on credit\nThe Fenmoor Salvage Table: wreck goods with the governor's seal; prices fixed, no haggling\nSister Ilse's Remedies: salt poultices and fever tea; free to anyone who prays first\nThe Gull's Nest: cheap charms against drowning; half of them are real",
  "Marsh Honey Stall: dark reed honey in clay jars; the beekeeper is blind\nThe Brass Compass: used navigation tools; one compass points at the Drowned Deep\nFog Bread: salt loaves baked on the quay; gone by the second bell",
  "Netmender's Rest: net repair while you wait; the mender trades secrets for knots\nCoinwasher's Cart: changes foreign coin at a bad rate, no questions\nThe Blue Shell: dye and painted shells; the Tide Guild buys its strike ribbons here",
];
// Arc and mystery options (review #500/#503): a new set on each call, so "Three more" differs.
const rounds = {};
const arcSets = {
  obstacle: [
    ["Captain Orrin Galt holds the only chart of the Gannet's last route and will trade it only for the chapel lantern.", "The Tide Guild has sworn that no one dives the Sunken Chapel until Lamp Night, and their divers watch the water.", "Lord Aldric Fenmoor bought the wreck rights and pays the harbor watch to keep everyone away from them."],
    ["Sister Ilse keeps the drowned crew's names, and she won't give them to anyone who works for Fenmoor.", "The Salt Choir sings the Gannet's survivors to sleep each night, and they won't wake for strangers.", "A storm season closes the outer reefs for three weeks."],
  ],
  struggle: [["Guilt over the sister she left behind on the Gannet", "Fear of hoping, in case the hope is false", "Pride: she won't ask anyone for help"]],
  clue: [["A Tide Guild ribbon caught on the chapel's bell rope", "Wet green thread snagged on the valve wheel", "A ledger page with the Gannet's cargo crossed out"]],
  // Card #580: secrets with their clues, as lines.
  secret: [["Key: Orrin sank the Gannet himself — It turns Wren's friend into the man who drowned her sister.\nClue: The Gannet's logbook in Orrin's sea chest — The Gull & Anchor, upstairs\nClue: Mara Vey saw Orrin row out that night — Brinehold docks\nClue: Salvage tokens stamped for Orrin — on any wrecker caught", "Useful: The Lamp-Mother's son crews a wrecker boat — It explains the bribe.\nClue: A boy's oilskin with her stitching — the Sunken Chapel\nClue: He brags on payday — The Gull & Anchor", "Minor: Fenmoor's guards fear the Sunken Chapel — A place to hide from them.\nClue: Guards make a warding sign at the marsh — Brinehold road"]],
  beat: [["Corva Fenmoor offers the party a bargain — When they next visit the manor", "A wrecker boat burns in the harbour — The night after Lamp Night", "Orrin begs the party to hide him — If the party saves him from the guards"]],
  conclusion: [["Corva Fenmoor hid the lamp oil to bargain for her sister — why it matters: the party can trade with her", "The Tide Guild knew the wreck was coming — why it matters: they will strike on Lamp Night", "Orrin Galt saw the lamp go out — why it matters: he is the only witness"]],
};
const encounter = {
  why: ["The ghouls guard the empty lantern hollow and drag anyone near the altar into the deep water."],
  terrain: ["Black water: knee-deep, difficult terrain; hides the ghouls until they grab\nPews: half cover, and can be torn free as a bridge\nDry altar: high ground the ghouls won't climb onto"],
  opening: ["Round 1: The brine ghoul rises behind the pews and grabs whoever carries a light; the eel swarm waits in the deep end."],
  twist: ["Round 2: The tide rises to waist height. Blood draws the mire eel swarm, which bites anyone wounded and still in the water."],
  breaks: ["When the ghoul drops below half its hit points, it drags its victim toward the east door and flees."],
  say_ground: ["Cold black water swallows your boots to the knee. Rows of rotten pews lean out of it, and at the far end a dry stone altar rises above the waterline, its lantern hollow empty."],
  say_opening: ["Behind the third pew the water bulges. Something pale and swollen surges up, grey hands reaching for the nearest lantern."],
  say_twist: ["A low roar fills the chapel as the tide pours through the broken windows. The water climbs to your waist, and something long and slick brushes past your legs."],
  say_breaks: ["The thing shrieks, lets go, and slides backward into the dark water toward the east door, leaving only ripples."],
  win: ["Light any lantern in the altar hollow and the ghoul sinks back. Or ring the tower bell, which drives them off for 1 minute."],
};

function answer(body) {
  const system = (body.system ?? []).map((b) => b.text ?? "").join("\n");
  const msg = body.messages?.[0]?.content;
  const prompt = typeof msg === "string" ? msg : (msg ?? []).map((c) => c.text ?? "").join("\n");
  if (system.includes("adding a relationship between two entries")) return rel;
  // Carter, Dec 11: the usual look of anything named in a picture or 3D request.
  if (system.includes("You help an image generator that doesn't know fantasy")) {
    const t = JSON.stringify(prompt).toLowerCase();
    return { looks: t.includes("tiefling") ? [{ name: "Tiefling", look: "red skin, two large curved horns, a long thin tail" }] : [] };
  }
  // Note #516: fill a 3D or picture request from the wiki. The schema's keys are the fields.
  if (system.includes("Fill a 3D model or picture request from the DM's wiki")) {
    const props = Object.keys(body.output_config?.format?.schema?.properties ?? {});
    const canned = { face: "Pale, tired eyes; lips moving in prayer", outfit: "Grey keeper's habit\nOil-blackened apron", pose: "Standing by the dark lamp, wringing a rag black with oil", wear: "Lamp oil on her hands and sleeves", must: "The oily rag in her hands", mood: "Oil-black walls\nWind that screams through the stair" };
    // Review #528: the stand-in "wrongly" offers the lighthouse's look as Light and effects; the app must drop it.
    return Object.fromEntries(props.map((k) => [k, canned[k] ?? ""]));
  }
  const keys = [...prompt.matchAll(/^(\w+): /gm)].map((m) => m[1]);
  if (prompt.includes("<fields_to_fill>")) {
    const fields = prompt.split("<fields_to_fill>")[1].split("</fields_to_fill>")[0].split("\n").filter(Boolean).map((l) => l.split(":")[0]);
    return {
      fields: fields.map((key) => ({
        key,
        options:
          key === "rumor" ? rumors
          : key === "body" ? handouts
          : key === "entries" ? tables
          : arcSets[key] ? arcSets[key][(rounds[key] = (rounds[key] ?? -1) + 1) % arcSets[key].length]
          : encounter[key] ?? (key.startsWith("t") ? ["Grab the nearest light-bearer and drag them under; flee at half HP."] : ["…"]),
      })),
    };
  }
  return { fields: keys.map((key) => ({ key, options: ["…"] })) };
}

http
  .createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d));
    req.on("end", () => {
      if (req.url === "/_log") {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ log }));
      }
      if (!req.url?.startsWith("/v1/messages")) {
        res.writeHead(404);
        return res.end();
      }
      const body = JSON.parse(raw || "{}");
      const data = answer(body);
      log.push({ system: (body.system ?? []).map((b) => b.text).join("\n"), prompt: body.messages?.[0]?.content, data });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: `msg_standin_${log.length}`,
          type: "message",
          role: "assistant",
          model: body.model,
          content: [{ type: "text", text: JSON.stringify(data) }],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 1000, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
        }),
      );
    });
  })
  .listen(port, "127.0.0.1", () => console.log(`Anthropic stand-in on ${port}`));
