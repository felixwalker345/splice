/*
 * Splice: the clients' small stories, for js/arcs.js. Plain data, no code.
 *
 * Nine people who come to the lab with a job each have a life going on around it:
 * two moments (on good terms, then as a friend) and one choice about that life.
 * A `where` with no x/y only says when to find them at home; nobody moves for these.
 * Same shapes as js/arcs.js; the same tests hold them to twelve words a line.
 */
(function (factory) {
  'use strict';
  const data = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = data;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.arcsClients = data;
  }
})(function () {
  'use strict';
  return {
    "morag": {
      "title": "The vat from 1998",
      "beats": [
        {
          "id": "morag-vat",
          "at": "warm",
          "lines": [
            "Morag is polishing a vat nobody has used since 1998.",
            "\"Mum's last batch. Perfect. I'm not risking a second.\"",
            "\"She called the lab a waste of money. She'd have liked you.\""
          ]
        },
        {
          "id": "morag-lid",
          "at": "friend",
          "lines": [
            "Morag has the vat lid off. First time in years.",
            "\"Your alarm caught my sugar three times. Maybe I'm due a risk.\""
          ],
          "choice": {
            "ask": "Should Morag brew in her mother's vat?",
            "options": [
              {
                "id": "brew",
                "label": "Brew in it",
                "lines": [
                  "\"Right. Forty minutes to fill. Don't watch, it's bad luck.\""
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "Morag hands you a bottle. The label says: Second Opinion.",
                    "\"It's good. It's not Mum's. That's allowed, turns out.\""
                  ]
                },
                "after": [
                  "Second Opinion's on tap at the buttery. Try it.",
                  "Barrel's half gone. People keep asking for Mum's recipe."
                ],
                "farewell": "\"Second Opinion sold out. Mum would have hated that. Proudly.\"",
                "keepsake": {
                  "id": "second-opinion",
                  "name": "a bottle of Second Opinion"
                }
              },
              {
                "id": "shut",
                "label": "Leave it shut",
                "lines": [
                  "\"Aye. Some things stay perfect by staying shut.\""
                ],
                "later": {
                  "days": 1,
                  "lines": [
                    "Morag has fixed a small brass plate to the vat.",
                    "It reads: 1998. Her mother's name. Then yours, smaller."
                  ]
                },
                "after": [
                  "The vat's still shut. Still the best batch in the glen.",
                  "I talk to it, some mornings. Don't look at me like that."
                ],
                "farewell": "\"The vat's still shut. Still perfect. Like her.\""
              }
            ]
          }
        }
      ],
      "open": "\"Still thinking about that vat. Ask me next year.\""
    },
    "agnes": {
      "title": "Nineteen years of nights",
      "beats": [
        {
          "id": "agnes-pew",
          "at": "warm",
          "lines": [
            "Sister Dall sits in the back pew, still in her ward shoes.",
            "\"Nineteen years of nights. This is the only quiet room.\"",
            "\"Isla goes home tomorrow. The jellyfish girl. Forty drawings.\""
          ],
          "where": {
            "room": "chapel",
            "from": 21,
            "to": 5
          },
          "hint": "I'm about in the chapel after my shift. Late, I'm afraid."
        },
        {
          "id": "agnes-letter",
          "at": "friend",
          "lines": [
            "Sister Dall has a transfer form. Days. Unsigned.",
            "\"Sunlight, apparently. I don't know who I'd be in it.\""
          ],
          "choice": {
            "ask": "Should Sister Dall move to days?",
            "options": [
              {
                "id": "days",
                "label": "Take the days",
                "lines": [
                  "\"Very well. I shall buy sunglasses. Ridiculous ones.\""
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "Sister Dall has a tan line. She is appalled by it.",
                    "\"Children are louder by day. I find I like them louder.\""
                  ]
                },
                "after": [
                  "I have seen four sunrises. Overrated. Lovely, mind.",
                  "The day staff talk constantly. I am learning to nod."
                ],
                "farewell": "\"Day shift. I saw the sunrise on the way here.\""
              },
              {
                "id": "nights",
                "label": "Stay on nights",
                "lines": [
                  "\"Somebody ought to be there in the dark. I'm good at it.\""
                ],
                "later": {
                  "days": 1,
                  "lines": [
                    "A drawing from the ward: a nurse, a jellyfish, a moon.",
                    "It's signed Isla, who has come back to visit. Well again."
                  ]
                },
                "after": [
                  "The night ward is calm. Your jellyfish does a lot of that.",
                  "Isla writes. Her letters are mostly jellyfish."
                ],
                "farewell": "\"Still on nights. Somebody has to keep the light on.\"",
                "keepsake": {
                  "id": "moon-drawing",
                  "name": "a drawing of a moon and a nurse"
                }
              }
            ]
          }
        }
      ],
      "open": "\"Still deciding about days. At night, mostly.\""
    },
    "iain": {
      "title": "A van called Biscuit",
      "beats": [
        {
          "id": "iain-van",
          "at": "warm",
          "lines": [
            "Iain is in the van, explaining the van. Then the dog.",
            "\"Biscuit. Best dog. Van's called Biscuit too. Confusing at the vet's.\""
          ]
        },
        {
          "id": "iain-stall",
          "at": "friend",
          "lines": [
            "Iain's van won't start. He is patting the dashboard.",
            "\"Garage says she's done. I says she's done when she says.\""
          ],
          "choice": {
            "ask": "What should Iain do about Biscuit the van?",
            "options": [
              {
                "id": "mend",
                "label": "Keep her going",
                "lines": [
                  "\"That's what I said! Well. That's what I thought.\""
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "Biscuit is back. She runs on spares and stubbornness.",
                    "\"Started first time this morning. I nearly cried. Did cry.\""
                  ]
                },
                "after": [
                  "Biscuit did two hundred miles yesterday. Complained about all of them.",
                  "Got a new exhaust. She sounds younger. She isn't."
                ],
                "farewell": "\"Biscuit made it. Parked on the grass. Sorry about the grass.\""
              },
              {
                "id": "rest",
                "label": "Let her rest",
                "lines": [
                  "\"Aye. Aye, she's earned a field. Big one. Sheep.\""
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "Iain has a new van. He has named it after you.",
                    "\"Don't be flattered. It rattles. Biscuit's in a field. Happy.\""
                  ]
                },
                "after": [
                  "The new van rattles in your honour. Every pothole.",
                  "Went to see Biscuit Sunday. Sheep have moved in."
                ],
                "farewell": "\"New van rattles in your honour. Biscuit sends her regards.\""
              }
            ]
          }
        }
      ],
      "open": "\"Biscuit's still going. Just. Ask me next year.\""
    },
    "lorna": {
      "title": "Painting light",
      "beats": [
        {
          "id": "lorna-look",
          "at": "warm",
          "lines": [
            "Dr Fife is looking at a dish the way painters look.",
            "\"I trained to paint light. Then I found out it grows.\""
          ]
        },
        {
          "id": "lorna-easel",
          "at": "friend",
          "lines": [
            "Dr Fife has an easel between the stacks. The canvas is bare.",
            "\"Twenty years since I painted. A director said I shouldn't.\""
          ],
          "choice": {
            "ask": "What should Dr Fife do with the easel?",
            "options": [
              {
                "id": "paint",
                "label": "Paint again",
                "lines": [
                  "She picks up a brush as if it might bite. It doesn't."
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "A small canvas on her desk: your dish, glowing, in oils.",
                    "\"It is yours. Paintings should leave the room they are made in.\""
                  ]
                },
                "after": [
                  "I paint before breakfast now. The light is honest then.",
                  "The director asked what I'm doing. Painting, I said. Slowly."
                ],
                "farewell": "\"I'm painting again. The sixth director has noticed. Good.\"",
                "keepsake": {
                  "id": "oil-dish",
                  "name": "a small oil painting of your dish"
                }
              },
              {
                "id": "hang",
                "label": "Hang an old one",
                "lines": [
                  "\"One. In the museum. Under a false name, mind.\""
                ],
                "later": {
                  "days": 1,
                  "lines": [
                    "A painting hangs in the library now. Signed: F. Glow.",
                    "Three students stop in front of it. Then four."
                  ]
                },
                "after": [
                  "F. Glow has admirers. F. Glow is being very calm about it.",
                  "Someone asked F. Glow for a commission. I am considering it."
                ],
                "farewell": "\"F. Glow has a waiting list. Don't tell the director.\""
              }
            ]
          }
        }
      ],
      "open": "\"The easel's still there. So is the question.\""
    },
    "coll": {
      "title": "Red pen, mostly ticks",
      "beats": [
        {
          "id": "coll-marking",
          "at": "warm",
          "lines": [
            "Mr Henderson is marking. Red pen. Mostly ticks, actually.",
            "\"They asked if you're real. I said real-ish. They were thrilled.\""
          ]
        },
        {
          "id": "coll-offer",
          "at": "friend",
          "lines": [
            "Mr Henderson has a job offer. Head of department. Elsewhere.",
            "\"More money. Fewer kids. The kids are the point, aren't they?\""
          ],
          "choice": {
            "ask": "What should Mr Henderson do?",
            "options": [
              {
                "id": "go",
                "label": "Take the job",
                "lines": [
                  "\"Right. Right. I'll take the posters. And the ugly kettle.\""
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "\"New school. Nobody there has seen a glowing cell. Yet.\"",
                    "He has started a lab club. Twelve members on day one."
                  ]
                },
                "after": [
                  "Lab club's at forty. Forty! Bring dishes next time.",
                  "My old lot write to me. Two want your job."
                ],
                "farewell": "\"New school's lab club has forty members. Your fault entirely.\""
              },
              {
                "id": "stay",
                "label": "Stay with them",
                "lines": [
                  "\"Yes. Obviously. I knew that. I needed someone to say it.\""
                ],
                "later": {
                  "days": 1,
                  "lines": [
                    "His class has made you a card. It glows. Mostly.",
                    "Inside, thirty names, and a drawing of you as a mitochondrion."
                  ]
                },
                "after": [
                  "Still here. Still the red pen. Still the ugly kettle.",
                  "My year nines want a trip to your lab. Brace."
                ],
                "farewell": "\"Still here, still blaming you. Thirty of them, every year.\"",
                "keepsake": {
                  "id": "class-card",
                  "name": "a card that glows, mostly"
                }
              }
            ]
          }
        }
      ],
      "open": "\"Still weighing that offer. Red pen in hand.\""
    },
    "bex": {
      "title": "Cue one",
      "beats": [
        {
          "id": "bex-rig",
          "at": "warm",
          "lines": [
            "Bex is rigging lights in the dining hall. For nobody.",
            "\"Practice. A rig wants using. Like a voice does.\""
          ]
        },
        {
          "id": "bex-show",
          "at": "friend",
          "lines": [
            "Bex has a show of her own. Lit by cells, not lamps.",
            "\"Opening night needs one glowing dish. Yours. That's cue one.\""
          ],
          "choice": {
            "ask": "How do you help with Bex's show?",
            "options": [
              {
                "id": "lend",
                "label": "Lend her the dish",
                "lines": [
                  "\"Brilliant. Standing by. Go cue one. Gorgeous.\""
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "The show was last night. Your dish got a standing ovation.",
                    "\"I got polite clapping. The dish got flowers. Fair.\""
                  ]
                },
                "after": [
                  "The dish has fans now. Someone sent it a card.",
                  "Opening night's on video. Watch for the gasp at cue one."
                ],
                "farewell": "\"Your dish got a standing ovation. I got clapping. Fine.\"",
                "keepsake": {
                  "id": "cue-sheet",
                  "name": "the cue sheet from opening night"
                }
              },
              {
                "id": "run",
                "label": "Run the board with her",
                "lines": [
                  "\"You on board, me on floor. Don't touch the red fader.\""
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "You ran the board. Bex ran the room. Nobody missed a cue.",
                    "\"We're touring. Three village halls. Glamour.\""
                  ]
                },
                "after": [
                  "Village hall two had a cat on stage. Best show yet.",
                  "Tour's done. Already planning the next. You in?"
                ],
                "farewell": "\"Our show's on tour. You're still on board. Don't argue.\""
              }
            ]
          }
        }
      ],
      "open": "\"The show's still in my head. One day. Cue one.\""
    },
    "sandy": {
      "title": "Slow livestock",
      "beats": [
        {
          "id": "sandy-rail",
          "at": "warm",
          "lines": [
            "Sandy leans on the railing, watching the lawn grow.",
            "\"Grass is just slow livestock. You learn to wait.\""
          ]
        },
        {
          "id": "sandy-son",
          "at": "friend",
          "lines": [
            "Sandy's son wants to sell the farm. Sandy hasn't said no.",
            "\"Thirty years of ribbing to let the lab in. Worth it, mind.\""
          ],
          "choice": {
            "ask": "What should Sandy do about the farm?",
            "options": [
              {
                "id": "visit",
                "label": "Bring his son to the lab",
                "lines": [
                  "\"He'll not come. ...He might. For you, he might.\""
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "Sandy's son came to the lab. Forty questions. Stayed till dark.",
                    "\"He's asking about sensors in the hoppers now. Mine.\""
                  ]
                },
                "after": [
                  "The lad's fitting sensors. They beep. The cows are unimpressed.",
                  "Not selling. Not this year. Maybe not ever."
                ],
                "farewell": "\"Lad's on an agri-science course now. Says it's your doing.\""
              },
              {
                "id": "sell",
                "label": "Let it go",
                "lines": [
                  "\"Aye. Land's land. It's the beasts I'll miss.\""
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "Sandy has sold the farm. He kept one hopper.",
                    "\"For visitors. They still come. So do I, Sundays.\""
                  ]
                },
                "after": [
                  "Got a wee garden now. Lettuce. Slow livestock, again.",
                  "The new folk let me check the hopper. Decent of them."
                ],
                "farewell": "\"Kept the one hopper. Visitors still come. So do I.\"",
                "keepsake": {
                  "id": "hopper-tag",
                  "name": "a feed-hopper tag with your name"
                }
              }
            ]
          }
        }
      ],
      "open": "\"Farm's still mine. For now. Grass keeps growing.\""
    },
    "eilidh": {
      "title": "Counting the reef",
      "beats": [
        {
          "id": "eilidh-photos",
          "at": "warm",
          "lines": [
            "Eilidh shows you two photos of the reef: 2004, then 2026.",
            "Less colour now. She says one word: \"Counting.\""
          ]
        },
        {
          "id": "eilidh-slate",
          "at": "friend",
          "lines": [
            "Eilidh hands you a photo of an empty dive slate.",
            "Under it, in pencil: \"Partner retired. Need one.\""
          ],
          "choice": {
            "ask": "Who should dive with Eilidh?",
            "options": [
              {
                "id": "priya",
                "label": "Send Priya",
                "lines": [
                  "Eilidh nods once. She writes Priya's name on the slate."
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "A photo arrives: Priya, upside down underwater, delighted.",
                    "On the back, one word: \"Good.\""
                  ]
                },
                "after": [
                  "A photo: Priya counting limpets. Caption: \"Loud.\"",
                  "A photo: two slates, both full. Caption: \"More.\""
                ],
                "farewell": "A photo of two divers. On the back: \"Thanks.\""
              },
              {
                "id": "you",
                "label": "Learn to dive yourself",
                "lines": [
                  "Eilidh hands you a mask. It is not a question."
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "A photo: you, in a mask, looking terrified.",
                    "On the back, one word: \"Good.\" Underlined twice."
                  ]
                },
                "after": [
                  "A photo: your slate, full of fish. Caption: \"Better.\"",
                  "A photo: the reef, a little brighter. Caption: \"Ours.\""
                ],
                "farewell": "A photo of the reef, brighter. One word: \"Ours.\"",
                "keepsake": {
                  "id": "dive-photo",
                  "name": "a photo of you in a mask"
                }
              }
            ]
          }
        }
      ],
      "open": "A photo of the reef. On the back: \"Later.\""
    },
    "rab": {
      "title": "Four a.m.",
      "beats": [
        {
          "id": "rab-dawn",
          "at": "warm",
          "lines": [
            "Rab, at the hall door, with bread. Four in the morning.",
            "\"Oven's on. Thirty-one years. Never late.\""
          ],
          "where": {
            "room": "hall",
            "from": 4,
            "to": 9
          },
          "hint": "\"Early. Come early.\""
        },
        {
          "id": "rab-wrist",
          "at": "friend",
          "lines": [
            "Rab, flour to the elbow. \"Wrist's going. Need hands.\"",
            "\"Apprentice. Or you. Your call. You've an eye.\""
          ],
          "choice": {
            "ask": "Who should learn Rab's bread?",
            "options": [
              {
                "id": "me",
                "label": "You do",
                "lines": [
                  "\"Four a.m. Apron. Don't talk.\""
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "You knead at four. Rab says nothing. High praise.",
                    "He hands you the first loaf you made. It is yours."
                  ]
                },
                "after": [
                  "\"Your loaf. Still bad. Getting less bad.\"",
                  "\"Flour. Water. Time. Same as cells.\""
                ],
                "farewell": "\"Your loaf. Still bad. Still yours. Bring flour.\"",
                "keepsake": {
                  "id": "your-loaf",
                  "name": "the first loaf you baked"
                }
              },
              {
                "id": "lad",
                "label": "Take an apprentice",
                "lines": [
                  "\"Fine. One. If he's late, he's gone.\""
                ],
                "later": {
                  "days": 2,
                  "lines": [
                    "Rab has an apprentice. Seventeen. Burns everything.",
                    "Rab is visibly delighted, which you've never seen."
                  ]
                },
                "after": [
                  "\"Lad's late. Lad's good. Don't tell him.\"",
                  "\"Lad burnt one. Ate it anyway. Good sign.\""
                ],
                "farewell": "\"Lad's loaf beat mine. Don't tell him.\""
              }
            ]
          }
        }
      ],
      "open": "\"Oven's on. Same as ever.\""
    },
  };
});
