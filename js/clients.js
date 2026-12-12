/*
 * Splice: the people who send the work.
 *
 * A contract used to arrive from an organisation: a brewery, a ward, a water board.
 * Organisations do not ring you back. People do. Every job on the board now belongs
 * to somebody with a name, a job of their own and a way of talking, and the jobs come
 * in chains: deliver Morag's sugar alarm and a month later she wants the other half
 * of it, and she remembers exactly what you built the first time.
 *
 * Plain data and pure functions. Nothing here touches the DOM or storage. The chains
 * themselves live on the contracts in js/contracts.js (`who` names the person,
 * `follows` names the job that has to land first, `recall` is what they say when they
 * come back); this module holds the people and how well they know you.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.clients = api;
  }
})(function () {
  'use strict';

  /*
   * The people. `place` is where they ring from, `hello` is the first time, `again`
   * is any time after that, and `thanks` is the tone they sign off in. A person with
   * `kind: 'rival'` is not a client; she is on the board for another reason entirely.
   */
  const PEOPLE = Object.freeze([
    Object.freeze({
      id: 'morag',
      name: 'Morag Bain',
      role: 'head brewer',
      place: 'Ninewells Brewery',
      hello: 'Morag rings at half seven in the morning, which is the middle of her day.',
      again: 'Morag again. She says she will not keep you, and then keeps you.',
    }),
    Object.freeze({
      id: 'agnes',
      name: 'Sister Agnes Dall',
      role: 'night sister',
      place: "St Mungo's children's ward",
      hello: 'Sister Dall writes on ward paper, in pencil, very politely.',
      again: 'Sister Dall writes again. The last one is still working, she says, twice.',
    }),
    Object.freeze({
      id: 'iain',
      name: 'Iain Rattray',
      role: 'borehole inspector',
      place: 'Tayside Water',
      hello: 'Iain leaves a message from a van, with the engine running.',
      again: 'Iain, from the same van, with a new problem and the old one solved.',
    }),
    Object.freeze({
      id: 'lorna',
      name: 'Dr Lorna Fyfe',
      role: 'curator',
      place: 'The Pitt Museum',
      hello: 'Dr Fyfe comes in person and looks at everything before she says anything.',
      again: 'Dr Fyfe is back, with a label in her hand and your name already on it.',
    }),
    Object.freeze({
      id: 'coll',
      name: 'Coll Henderson',
      role: 'biology teacher',
      place: 'Harris Academy',
      hello: 'Mr Henderson emails during third period. You can hear third period in it.',
      again: 'Mr Henderson emails again. The class has questions and he has forwarded them.',
    }),
    Object.freeze({
      id: 'bex',
      name: 'Bex Tulloch',
      role: 'lighting designer',
      place: 'Dundee Rep',
      hello: 'Bex calls from the stalls, mid-rig, shouting gently.',
      again: 'Bex calls again, from the same seat, about the same show, differently.',
    }),
    Object.freeze({
      id: 'sandy',
      name: 'Sandy Gowrie',
      role: 'farmer',
      place: 'Balgay Farm',
      hello: 'Sandy turns up with a feed bucket and an idea in it.',
      again: 'Sandy is back. The hoppers work. Now it is the other end of the shed.',
    }),
    Object.freeze({
      id: 'rab',
      name: 'Rab Soutar',
      role: 'baker',
      place: 'Fisher & Donaldson',
      hello: 'Rab asks for one thing, in one line, at four in the morning.',
      again: 'Rab, four in the morning again, flour on the phone.',
    }),
    Object.freeze({
      id: 'eilidh',
      name: 'Eilidh Strang',
      role: 'reef keeper',
      place: 'Oban Marine Station',
      hello: 'Eilidh sends photographs of a tank and no text at all.',
      again: 'Eilidh sends more photographs. One of them has your dish in it.',
    }),
  ]);

  /* How a working relationship reads, by jobs delivered for that person. */
  const REGARDS = Object.freeze([
    Object.freeze({ at: 0, id: 'new', name: 'new client', line: 'Has not worked with you before.' }),
    Object.freeze({ at: 1, id: 'known', name: 'worked with you once', line: 'Knows your bench now.' }),
    Object.freeze({ at: 2, id: 'regular', name: 'a regular', line: 'Rings you first.' }),
    Object.freeze({ at: 3, id: 'friend', name: 'a friend of the lab', line: 'Sends work and shortbread.' }),
  ]);

  function personById(id) {
    return PEOPLE.find(function (p) { return p.id === id; }) || null;
  }

  /* The person behind a contract, by its `who`. */
  function personFor(contract) {
    return contract && contract.who ? personById(contract.who) : null;
  }

  /* How many of a person's jobs are delivered, from a contracts record's `done`. */
  function deliveredFor(personId, contractList, done) {
    const list = contractList || [];
    let n = 0;
    for (const c of list) {
      if (c.who === personId && done && done[c.id]) n += 1;
    }
    return n;
  }

  function regardFor(count) {
    let out = REGARDS[0];
    for (const r of REGARDS) {
      if (count >= r.at) out = r;
    }
    return out;
  }

  /*
   * The line a person opens a job with: the first-time greeting, or the returning one
   * where they have worked with you before.
   */
  function greeting(person, delivered) {
    if (!person) return '';
    return delivered > 0 ? person.again : person.hello;
  }

  /*
   * Everything the board needs to show one job as coming from a person: who they are,
   * where from, how well they know you, what they say coming in, and what they
   * remember about the last job, if this one follows another.
   */
  function introduce(contract, contractList, done) {
    const person = personFor(contract);
    if (!person) return null;
    const delivered = deliveredFor(person.id, contractList, done);
    const regard = regardFor(delivered);
    return {
      person: person,
      who: person.name + ', ' + person.role + ', ' + person.place,
      delivered: delivered,
      regard: regard,
      greeting: greeting(person, delivered),
      recall: (delivered > 0 && contract.recall) ? contract.recall : '',
    };
  }

  /* Who is on the books at all, with how much of their work is done. */
  function roster(contractList, done) {
    const list = contractList || [];
    return PEOPLE.map(function (person) {
      const theirs = list.filter(function (c) { return c.who === person.id; });
      const delivered = theirs.filter(function (c) { return done && done[c.id]; }).length;
      return {
        person: person,
        jobs: theirs.length,
        delivered: delivered,
        regard: regardFor(delivered),
      };
    }).filter(function (row) { return row.jobs > 0; });
  }

  return {
    PEOPLE: PEOPLE,
    REGARDS: REGARDS,
    personById: personById,
    personFor: personFor,
    deliveredFor: deliveredFor,
    regardFor: regardFor,
    greeting: greeting,
    introduce: introduce,
    roster: roster,
  };
});
