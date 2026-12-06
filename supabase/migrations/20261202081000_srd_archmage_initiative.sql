-- Archmage prints Initiative +7 (17), which doesn't fit DEX +2 with PB +4, so the
-- checked backfill skipped it. Open5e's SRD 2024 data and the 2024 Monster Manual agree
-- on +7, so it is set here by hand.
update public.compendium_entries e
set data = e.data || '{"initiative": {"modifier": 7, "score": 17}}'::jsonb
from public.content_sources c
where c.id = e.source_id and c.kind = 'srd' and e.kind = 'creature'
  and e.slug = 'archmage'
  and (e.data->'initiative' is null or e.data->'initiative' = 'null'::jsonb);
