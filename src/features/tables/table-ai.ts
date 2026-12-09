// "Fill the table with AI" (note #431). Pure, so it is unit-tested.

/**
 * What the AI is told one entry is. Every entry must be one example of the thing the table's name
 * names: a "Market stalls" table lists stalls (name, what it sells, a detail), not what happens at
 * them or who walks past. Events and people only when the name asks for them.
 */
export function tableHint(name: string): string {
  const n = name.trim();
  return [
    "10 new entries, one per line, no numbers or bullets.",
    n
      ? `Every entry is one example of exactly what the table's name "${n}" names, so the DM can roll and read it straight out. Work out what one entry is from the name before writing.`
      : "Every entry is one example of the same kind of thing, the thing the DM is making a table of.",
    'If the name names a kind of place, shop, stall, building, ship or thing (like "Market stalls", "Taverns", "Trinkets"), each entry IS one of them: its name, then what it is or sells, then one detail that makes it memorable. Example for "Market stalls": "The Salted Hook: smoked eel and harbor gossip; the owner weighs coins, not fish."',
    'Write what happens, who is there or what they are doing ONLY when the name asks for that (like "Street encounters", "Dock events", "Who is at the bar").',
    "Keep each line short and concrete. Make the ten varied, and tie several to names, factions or places in the campaign. Dice like 1d4 are fine. Never repeat an entry already in the table.",
  ].join(" ");
}
