// ***********************************************
// This example commands.js shows you how to
// create various custom commands and overwrite
// existing commands.
//
// For more comprehensive examples of custom
// commands please read more here:
// https://on.cypress.io/custom-commands
// ***********************************************
//
//
// -- This is a parent command --
// Cypress.Commands.add('login', (email, password) => { ... })
//
//
// -- This is a child command --
// Cypress.Commands.add('drag', { prevSubject: 'element'}, (subject, options) => { ... })
//
//
// -- This is a dual command --
// Cypress.Commands.add('dismiss', { prevSubject: 'optional'}, (subject, options) => { ... })
//
//
// -- This will overwrite an existing command --
// Cypress.Commands.overwrite('visit', (originalFn, url, options) => { ... })
import homepageSelectors from './selectors/homepageSelectors';

Cypress.Commands.add('loginFrontend', (email, password) => {
  cy.get(homepageSelectors.loginDropdown).click();
  cy.get(homepageSelectors.userNameField).type(email);
  cy.get(homepageSelectors.passwordField).type(password, { log: false }); //DO NOT STORE NON-THROWAWAY ACCOUNT PASSWORDS IN THE SETUP-DATA FIXTURE.
  cy.get(homepageSelectors.loginButton).click();
});

Cypress.Commands.add('logoutFrontend', () => {
  cy.get(homepageSelectors.profileMenu).realHover();
  cy.get(homepageSelectors.logoutLink).should('be.visible').click();
});

Cypress.Commands.add(
  'createGame',
  (baseUrl: string, gameName: string, prefsId: string, gamePassword: string = 'asdf') => {
    cy.visit(`${baseUrl}/create.php?prefs_id=${prefsId}`);
    cy.get('input[name="game_name"]').type(gameName);
    cy.get('input[name="game_password"]').type(gamePassword);
    cy.get('input[name="create"]').click();
    cy.url()
      .should('include', '/yourgames.php#game_')
      .then((url) => {
        const gameID = new URL(url).hash.replace('#game_', '');
        cy.log(`Created gameID: ${gameID}`);
        return cy.wrap(gameID);
      });
  }
);

// Note: Command might only work with one active game at a time.
Cypress.Commands.add('deleteGame', (baseUrl: string, gameID: string) => {
  cy.visit(`${baseUrl}/yourgames.php#game_${gameID}`);
  cy.xpath(`//b[text()='Delete Game']`).click({ multiple: true });
});

Cypress.Commands.add('enterGame', (baseUrl: string, gameName: string) => {
  cy.visit(`${baseUrl}/yourgames.php`);
  cy.contains(gameName).click();
  cy.url().should('include', '/game.php');
});

Cypress.Commands.add('resign', (password: string) => {
  cy.contains('Menu').click();
  cy.contains('Resign').click();
  cy.get('input[type="password"]').type(password, { log: false });
  cy.get('.resign-conf-btn').click();
});

// Resign a started game so the run leaves no active game behind. In hot seat this resigns the
// player to move, which ends a 1v1
Cypress.Commands.add('resignGame', (baseUrl: string, gameID: string, password: string) => {
  // eslint-disable-next-line cypress/no-unnecessary-waiting -- AWBW rate-limits quick page loads
  cy.wait(3000);
  cy.visit(`${baseUrl}/game.php?games_id=${gameID}`);
  cy.waitForGameSocket();
  cy.resign(password);
  cy.contains('has resigned!', { timeout: 10000 }).should('be.visible');
});

// unit string REQUIRED for airports
Cypress.Commands.add('buildUnitOnNthBuilding', (position: number, unit: string = 'Infantry') => {
  cy.get(`.game-building`).eq(position).click();
  cy.contains(unit).click();
});

// useful for making infantry capture specific properties
Cypress.Commands.add(
  'moveNthUnitAndPerformActionOnNthBuilding',
  (unitPosition: number, buildingPosition: number, actionNumber: number) => {
    cy.get(`.game-unit`).eq(unitPosition).click();
    cy.get(`.movement-tile`).invoke('css', 'display', 'none');
    cy.get(`.game-building`).eq(buildingPosition).click();
    cy.get(`.menu-option`).eq(actionNumber).click(); // capt button
  }
);

// to be used for tests such as deleting units
Cypress.Commands.add(
  'doubleClickNthUnitAndPerformAction',
  (unitPosition: number, actionNumber: number) => {
    cy.get(`.game-unit`).eq(unitPosition).dblclick();
    cy.get(`.menu-option`).eq(actionNumber).click(); // capt button
  }
);

// A global of the game page, read with eval since it may be declared with `let`
const pageVar = <T>(win: Window, name: string): T | undefined =>
  (win as unknown as { eval: (code: string) => T | undefined }).eval(
    `typeof ${name} === "undefined" ? undefined : ${name}`
  );

// Wait until the game page's socket is open and its damage table has loaded
Cypress.Commands.add('waitForGameSocket', () => {
  cy.window({ timeout: 20000 }).should((win) => {
    expect(pageVar<WebSocket>(win, 'webSocket')?.readyState, 'socket open').to.equal(1);
    expect(pageVar(win, 'baseDamageValues'), 'damage table loaded').to.have.property('ATTACK1');
  });
});

// Keep the messages the game's socket receives from here on, in window.awbwMessages
type Recording = { awbwMessages?: unknown[] };
const recordSocketMessages = (win: Window) => {
  const w = win as unknown as Recording;
  w.awbwMessages = [];
  pageVar<WebSocket>(win, 'webSocket')!.addEventListener('message', (e) =>
    w.awbwMessages!.push(e.data)
  );
};
const socketMessages = (win: Window) => (win as unknown as Recording).awbwMessages ?? [];
// The page has played out every reply it received (HP icons are updated only then)
const pageIdle = (win: Window) =>
  pageVar(win, 'ongoingAction') === false &&
  (pageVar<unknown[]>(win, 'actionQueue') ?? []).length === 0;

// Reload and wait for the page to finish setting up (menus opened before then get closed)
Cypress.Commands.add('reloadGame', () => {
  // times: 1, so a later reload's alias doesn't match an earlier reload's request
  cy.intercept({ method: 'POST', url: '**/api/game/fetch_actions.php', times: 1 }).as(
    'fetchActions'
  );
  cy.reload();
  cy.wait('@fetchActions', { timeout: 20000 });
  cy.waitForGameSocket();
  // eslint-disable-next-line cypress/no-unnecessary-waiting -- let the page finish setting up
  cy.wait(1000);
});

Cypress.Commands.add('endTurn', () => {
  cy.waitForGameSocket();
  cy.get(`#end-turn`).click();
  cy.get(`.end-turn-conf-btn`).click();
  // eslint-disable-next-line cypress/no-unnecessary-waiting -- end turn popup cycle
  cy.wait(6000);
});

// Like createGame, with funds settings. mapQuery is e.g. `maps_id=12345`
Cypress.Commands.add(
  'createGameWithFunds',
  (
    baseUrl: string,
    gameName: string,
    mapQuery: string,
    funds: number,
    startingFunds: number,
    gamePassword: string = 'asdf'
  ) => {
    cy.visit(`${baseUrl}/create.php?${mapQuery}`);
    const fundsValue = funds === 0 ? '-1' : String(funds); // the 0 option's value is -1
    // Changing funds reloads the form, unless it's already selected
    cy.get('select[name="funds"]').then((sel) => {
      if (sel.val() === fundsValue) return;
      cy.window().then(
        (win) => ((win as unknown as { beforeReload?: boolean }).beforeReload = true)
      );
      cy.get('select[name="funds"]').select(fundsValue);
      cy.window().should((win) => {
        expect((win as unknown as { beforeReload?: boolean }).beforeReload).to.equal(undefined);
      });
    });
    cy.get('select[name="funds"]').should('have.value', fundsValue);
    cy.get('select[name="starting_funds"]').select(String(startingFunds));
    cy.get('input[name="game_name"]').type(gameName);
    cy.get('input[name="game_password"]').type(gamePassword);
    cy.get('input[name="create"]').click();
    cy.url()
      .should('include', '/yourgames.php#game_')
      .then((url) => {
        const gameID = new URL(url).hash.replace('#game_', '');
        cy.log(`Created gameID: ${gameID}`);
        return cy.wrap(gameID);
      });
  }
);

// Set every player's CO before the game starts (1 is Andy)
Cypress.Commands.add('setCOForAllPlayers', (baseUrl: string, gameID: string, coID: number) => {
  cy.visit(`${baseUrl}/yourgames.php#game_${gameID}`);
  cy.get(`[id^="game_${gameID}_p_"][id$="_co_selector"]`).each(($selector) => {
    const playerID = Number($selector.attr('id')!.split('_')[3]);
    cy.request('POST', `${baseUrl}/api/game/info.php`, {
      method: 'updateCO',
      id: Number(gameID),
      coID,
      playerID,
    })
      .its('body')
      .should('equal', true);
  });
});

// Set each player's CO before the game starts, in the order the players are listed
// (the game's creator first). coIDs are AWBW's: 1 is Andy
Cypress.Commands.add('setCOs', (baseUrl: string, gameID: string, coIDs: number[]) => {
  cy.visit(`${baseUrl}/yourgames.php#game_${gameID}`);
  cy.get(`[id^="game_${gameID}_p_"][id$="_co_selector"]`)
    .should('have.length', coIDs.length)
    .each(($selector, i) => {
      const playerID = Number($selector.attr('id')!.split('_')[3]);
      cy.request('POST', `${baseUrl}/api/game/info.php`, {
        method: 'updateCO',
        id: Number(gameID),
        coID: coIDs[i],
        playerID,
      })
        .its('body')
        .should('equal', true);
    });
  cy.reload();
});

// The page's unitsInfo
type UnitsInfo = Record<string, Record<string, unknown> & { units_x: number; units_y: number }>;
const unitsInfoOf = (win: Window) => pageVar<UnitsInfo>(win, 'unitsInfo');

// data-x/data-y go stale after moves, so find the unit through unitsInfo
Cypress.Commands.add('unitAt', (x: number, y: number) => {
  const idAt = (win: Window) => {
    const units = unitsInfoOf(win) ?? {};
    return Object.keys(units).find(
      // skip units inside transports
      (k) =>
        units[k] &&
        units[k].units_carried !== 'Y' &&
        +units[k].units_x === x &&
        +units[k].units_y === y
    );
  };
  return cy
    .window()
    .should((win) => {
      expect(idAt(win), `a unit at (${x}, ${y})`).not.to.equal(undefined);
    })
    .then((win) => cy.get(`span[data-unit-id="${idAt(win)}"]`));
});

// Name of the unit on a tile, e.g. 'Md.Tank'
Cypress.Commands.add('unitNameAt', (x: number, y: number) => {
  return cy.unitAt(x, y).then(($unit) =>
    cy.window().then((win) => {
      const units = unitsInfoOf(win) ?? {};
      return String(units[$unit.attr('data-unit-id')!]?.units_name);
    })
  );
});

// Waits until the tile holds no unit of that name (destroyed, or never there)
Cypress.Commands.add('noUnitNamedAt', (x: number, y: number, name: string) => {
  cy.window().should((win) => {
    const units = unitsInfoOf(win) ?? {};
    const there = Object.values(units).find(
      (u) => u && u.units_carried !== 'Y' && +u.units_x === x && +u.units_y === y
    );
    expect(there?.units_name, `unit at (${x}, ${y})`).to.not.equal(name);
  });
});

Cypress.Commands.add('buildUnitAt', (x: number, y: number, unit: string) => {
  cy.waitForGameSocket();
  cy.get('body').then(($body) => {
    const before = $body.find('.game-unit').length;
    // force: the HQ image can overlap the next tile
    cy.get(`.game-building[data-x="${x}"][data-y="${y}"]`).click({ force: true });
    // exact name, so 'Tank' doesn't match Md.Tank
    cy.get('.build-options-game li.menu-option')
      .filter(shown)
      .contains(new RegExp(`^\\s*${unit}\\s*\\d`))
      .click({ force: true });
    cy.get('.game-unit', { timeout: 15000 }).should('have.length', before + 1);
  });
  cy.unitAt(x, y).should('exist');
});

// Visible menu options. Click them with force: Cypress calls menus near the map edge hidden
const shown = (_: number, el: HTMLElement) => el.offsetParent !== null;
// Struck-out options (class "forbidden") are shown but can't be picked
const available = (_: number, el: HTMLElement) =>
  shown(_, el) && !el.classList.contains('forbidden');

// Select a unit and click a tile to move to. The page builds the path from mouse position,
// so send a positioned mousemove first
Cypress.Commands.add('clickMoveTo', (fromX: number, fromY: number, toX: number, toY: number) => {
  cy.waitForGameSocket();
  cy.unitAt(fromX, fromY).click();
  const tile = `.movement-tile[style*="left: ${toX * 16 - 1}px"][style*="top: ${toY * 16 - 1}px"]`;
  cy.get(tile).should('exist');
  cy.window().then((w) => {
    const r = w.document.querySelector('#map-background')!.getBoundingClientRect();
    const [x, y] = [r.left + toX * 16 + 8, r.top + toY * 16 + 8];
    cy.get('#gamemap').trigger('mousemove', {
      eventConstructor: 'MouseEvent',
      clientX: x,
      clientY: y,
      pageX: x + w.scrollX,
      pageY: y + w.scrollY,
      force: true,
    });
  });
  cy.get(tile).first().click({ force: true });
});

// Move a unit and leave its action menu open
Cypress.Commands.add('moveUnitTo', (fromX: number, fromY: number, toX: number, toY: number) => {
  cy.clickMoveTo(fromX, fromY, toX, toY);
  cy.get('.unit-options-game .menu-option').filter(shown).should('not.have.length', 0);
});

// Names of the open menu's available options ([] if none)
Cypress.Commands.add('menuOptions', () => {
  return cy
    .get('.unit-options-game')
    .then(($menus) =>
      Cypress._.map($menus.find('.menu-option').filter(available), (o) => o.innerText.trim())
    );
});

// Pick an action in the open unit menu
Cypress.Commands.add('chooseAction', (action: string) => {
  cy.get('.unit-options-game .menu-option')
    .filter(available)
    .contains(action)
    .click({ force: true });
});

// Wait for the server to apply a move; reloading earlier loses it
Cypress.Commands.add('waitUntilMovedFrom', (x: number, y: number) => {
  cy.window({ timeout: 15000 }).should((win) => {
    const units = unitsInfoOf(win) ?? {};
    const left = Object.values(units).some(
      (u) => u && u.units_carried !== 'Y' && +u.units_x === x && +u.units_y === y
    );
    expect(left, `unit gone from (${x}, ${y})`).to.equal(false);
  });
});

// Move a unit and pick an action
Cypress.Commands.add(
  'moveUnitAndChoose',
  (fromX: number, fromY: number, toX: number, toY: number, action: string) => {
    cy.moveUnitTo(fromX, fromY, toX, toY);
    cy.chooseAction(action);
    // These move nothing until a target is clicked (fireAt, repairAt)
    if (!['Fire', 'Repair', 'Unload'].includes(action)) {
      cy.waitUntilMovedFrom(fromX, fromY);
    }
  }
);

// Names of the units a transport carries
Cypress.Commands.add('cargoAt', (x: number, y: number) => {
  return cy.unitAt(x, y).then(($unit) =>
    cy.window().then((win) => {
      const units = unitsInfoOf(win) ?? {};
      const transport: Record<string, unknown> = units[$unit.attr('data-unit-id')!] ?? {};
      return ['units_cargo1_units_id', 'units_cargo2_units_id']
        .map((k) => transport[k])
        .filter((id) => id && Number(id) > 0)
        .map((id) => String(units[String(id)]?.units_name));
    })
  );
});

// Pick an action without moving
Cypress.Commands.add('actInPlace', (x: number, y: number, action: string) => {
  cy.waitForGameSocket();
  cy.unitAt(x, y).dblclick();
  cy.chooseAction(action);
});

// Fire without moving, and wait until the attack has played out
Cypress.Commands.add('attackInPlace', (x: number, y: number, targetX: number, targetY: number) => {
  cy.actInPlace(x, y, 'Fire');
  cy.fireAt(targetX, targetY);
});

// After choosing Fire, click the target and wait until the attack has played out: the target
// destroyed or showing damage, or (for a hit that leaves it at 10) the page done with the reply
Cypress.Commands.add('fireAt', (x: number, y: number) => {
  cy.unitAt(x, y)
    .invoke('attr', 'data-unit-id')
    .then((targetID) => {
      cy.window().then(recordSocketMessages);
      cy.get(`.dmg-square[data-attack-uid="${targetID}"]`).click({ force: true });
      cy.window({ timeout: 15000 }).should((win) => {
        const target = Cypress.$(win.document).find(`.game-unit[data-unit-id="${targetID}"]`);
        const replied = socketMessages(win).some((m) => /"action":\s*"Fire"/.test(String(m)));
        expect(
          target.length === 0 ||
            target.find('.unit-ricon').is(':visible') ||
            (replied && pageIdle(win)),
          'attack played out'
        ).to.equal(true);
      });
    });
});

// After choosing Repair, click the unit
Cypress.Commands.add('repairAt', (x: number, y: number) => {
  cy.unitAt(x, y)
    .invoke('attr', 'data-unit-id')
    .then((targetID) => {
      cy.get(`.repair-square[data-repair-id="${targetID}"]`).click({ force: true });
      cy.get('.repair-square').should('not.exist');
      // eslint-disable-next-line cypress/no-unnecessary-waiting -- a refused repair changes nothing on the page
      cy.wait(3000);
    });
});

// HP shown on the map (no icon means 10). The page draws an attack's HP icon a second after
// the attack, and an icon counts as hidden until its image has loaded, so first wait until
// the icon shows the HP the page holds for the unit
Cypress.Commands.add('displayedHpAt', (x: number, y: number) => {
  const shownHp = ($icon: JQuery<HTMLElement>) => {
    if (!$icon.is(':visible')) return 10;
    const hp = /\/(\d+)\.gif/.exec($icon.attr('src') ?? '');
    expect(hp, 'HP icon').to.not.equal(null);
    return Number(hp![1]);
  };
  return cy
    .unitAt(x, y)
    .find('.unit-ricon')
    .should(($icon) => {
      const units = unitsInfoOf($icon[0].ownerDocument.defaultView!) ?? {};
      const held = Number(units[$icon.parent().attr('data-unit-id')!]?.units_hit_points);
      // hidden HP ("?") has no number to wait for
      if (Number.isFinite(held)) {
        expect(shownHp($icon), `HP icon at (${x}, ${y})`).to.equal(held);
      }
    })
    .then(shownHp);
});

// Activate the CO power ('cop') or super power ('scop') of the player to move
Cypress.Commands.add('activatePower', (power: 'cop' | 'scop') => {
  cy.waitForGameSocket();
  // The power's result comes back on the game's websocket: keep what arrives from here on
  cy.window().then(recordSocketMessages);
  // Every player has power buttons; only the player to move's ready one is clickable
  cy.get(`.${power}-button[data-power-clickable="true"]`)
    .filter(shown)
    .first()
    .click({ force: true });
});

// Find missileCoords anywhere in a response body (an object, or JSON in a string)
const findMissileCoords = (body: unknown): { x: number; y: number }[] | undefined => {
  if (typeof body === 'string') {
    try {
      return findMissileCoords(JSON.parse(body));
    } catch {
      return undefined;
    }
  }
  if (body === null || typeof body !== 'object') return undefined;
  const coords = (body as { missileCoords?: { x: unknown; y: unknown }[] }).missileCoords;
  if (Array.isArray(coords)) return coords.map((c) => ({ x: Number(c.x), y: Number(c.y) }));
  for (const value of Object.values(body)) {
    const found = findMissileCoords(value);
    if (found) return found;
  }
  return undefined;
};

// Where the power's missiles landed, from the power's message on the game's websocket (the
// same missileCoords a replay's Power action carries). Call it after activatePower. Yields once
// the page has played the power out, so HP read after it is current.
Cypress.Commands.add('missileTargets', () => {
  return cy
    .window({ timeout: 20000 })
    .should((win) => {
      expect(
        socketMessages(win).some((m) => findMissileCoords(m)),
        "missileCoords in the power's message"
      ).to.equal(true);
      expect(pageIdle(win), 'power played out').to.equal(true);
    })
    .then((win) => {
      const msg = socketMessages(win).find((m) => findMissileCoords(m));
      // AWBW's new "Z" engine marks every unit in a Move or Power record with
      // "type": "Detailed"; the classic engine never does
      const zEngine = JSON.stringify(msg).includes('Detailed');
      Cypress.log({ name: 'engine', message: zEngine ? 'Z' : 'classic' });
      return findMissileCoords(msg)!.map((c) => [c.x, c.y]);
    });
});

// Funds of a country by code: 'os', 'bm', ...
Cypress.Commands.add('fundsOf', (country: string) => {
  return cy
    .get(`img.player-country-logo[src*="/${country}logo"]`)
    .closest('.player-overview-container')
    .find('.player-funds')
    .invoke('text')
    .then((text) => Number(text.replace(/\D/g, '')));
});

// Join a game again as the next country (hot seat)
Cypress.Commands.add(
  'joinAgainAsAnotherCountry',
  (baseUrl: string, gameID: string, coID: number = 1) => {
    cy.visit(`${baseUrl}/yourgames.php#game_${gameID}`);
    cy.get(`a[href^="join.php?games_id=${gameID}&"]`)
      .contains('Join Again As Another Country (Hotseat)')
      .click();
    cy.get('input[name="co_id"]').invoke('val', String(coID));
    cy.get('.submit').click();
    cy.url().should('not.include', 'join.php');
  }
);

Cypress.Commands.add('startGame', (baseUrl: string, gameID: string) => {
  cy.visit(`${baseUrl}/yourgames.php#game_${gameID}`);
  cy.get(`a[onclick*="startURL${gameID})"]`).contains('Start Game').click();
});

// Uploads a map in AWBW's text format (unpublished) and yields its id. Run it logged in.
Cypress.Commands.add('uploadTestMap', (baseUrl: string, file: string, name: string) => {
  cy.visit(baseUrl + 'uploadmap.php');
  cy.get('select[name="format"]').select('AWBW');
  cy.get('input[name="mapfile"]').selectFile(file);
  cy.get('input[name="name"]').type(name);
  cy.get('form[action="uploadmap.php"] input[type="submit"]').click();
  // eslint-disable-next-line cypress/no-unnecessary-waiting -- AWBW rate-limits quick page loads
  cy.wait(3000);
  cy.visit(baseUrl + 'design.php');
  return cy
    .contains('a', name)
    .invoke('attr', 'href')
    .then((href) => String(href).match(/maps_id=(\d+)/)?.[1] ?? '');
});

// Predeploys units on a map of yours with the map editor: each unit as a click with the unit
// tool would add it (the editor's own unit record), then the editor's own save. Units are named
// as AWBW names them ("Neotank", "B-Copter"), countries by code ("os", "bm"); hp defaults to 10.
Cypress.Commands.add(
  'placeUnitsInEditor',
  (
    baseUrl: string,
    mapId: string,
    units: { country: string; unit: string; x: number; y: number; hp?: number }[]
  ) => {
    cy.visit(baseUrl + `editmap.php?maps_id=${mapId}`);
    cy.window().its('designMapEditor.baseInfo.units').should('not.be.empty');
    cy.window().then((w) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ed = (w as any).designMapEditor;
      const kinds = ed.baseInfo.units as Record<string, Record<string, unknown>>;
      const idOf = (name: string) => {
        const found = Object.entries(kinds).find(([, k]) =>
          Object.values(k).some(
            (v) => typeof v === 'string' && v.toLowerCase() === name.toLowerCase()
          )
        );
        if (!found) throw new Error(`no unit named ${name}`);
        return found[0];
      };
      ed.units = (ed.units || []).filter(
        (old: { units_x: number; units_y: number }) =>
          !units.some((u) => u.x == old.units_x && u.y == old.units_y)
      );
      units.forEach((u) => {
        const id = idOf(u.unit);
        ed.units.push({
          units_id: Number(id),
          units_x: u.x,
          units_y: u.y,
          units_hit_points: u.hp ?? 10,
          units_code: u.country.toLowerCase(),
          units_image: kinds[id]?.['units_image'],
          units_top: u.y * 16,
          units_left: u.x * 16,
        });
      });
      ed.saveStatus = false;
      return ed.saveMap();
    });
    cy.window().its('designMapEditor.saveStatus').should('equal', true);
  }
);
