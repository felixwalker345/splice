# Sound effects

Empty on purpose.

The brief named the Kenney CC0 sound packs, but `kenney.nl` returned HTTP 403 to every
scripted request from the environment this was built in, so no file could be fetched and
no licence file could be read.

Rather than commit an asset whose licence was never read, the sounds are generated at
run time in `js/audio.js` with the Web Audio API: square waves with hard gain envelopes,
which suit the pixel art look. There are five, for placing a part, pressing a button,
removing a part, an error, and a success fanfare.

Sound effects are on by default (rule 11: every action answers). Music starts off until
the player turns it on from the title screen. See CREDITS.md.

Every click answers (rule 11): `audio.answerClicks` listens for clicks on any button, part
or toggle, and plays the plain press when the screen's own handler played nothing. A
screen that wants its own sound simply calls `audio.play`, and the press steps aside.
