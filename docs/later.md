# Later

Parked ideas (rule 14). Write new work found mid-task here instead of building it. One line each, with the date.


## Campus places waiting to be rebuilt (2026-12-13)

The campus restarted from empty around the new art (see docs/art-list.md). Until each place
returns, its job is out of reach: the grant pieces (fountain, market stall, observatory, greenhouse: the grants
office still sells them, but nothing shows on the map yet), the five campus people, the
groundskeeper's shed, and three notes (pond-card, garden-letter, library-scrap, parked with
room: null in js/explore.js). Put each back when its place is rebuilt.


- **The secrets drawer has no way in.** Its only opener was the hidden one-screen lab's
  drawer prop, which was never shown in the walkable lab. The 'drawer-open' action is
  still registered (js/secrets-ui.js); a prop in the room needs `use: 'drawer-open'`.
  Found while deleting the hidden lab, 2026-12-13.
