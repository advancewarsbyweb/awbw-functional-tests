import { v4 as uuidv4 } from 'uuid';
import {
  ANDY,
  type Attack,
  BM_PEN_ATTACKS,
  CASES,
  OS_PEN_ATTACKS,
  PEN,
  PEN_COLUMNS,
  STURM,
  STURM_PEN,
  STURM_PEN_ATTACKS,
} from '../support/missile-cases';

// The cases, the aim rule and how their maps are made: ../support/missile-cases.ts

describe('missile-power-tests', () => {
  let data: Record<string, string> & { TestURL: string };
  let accountData: { StandardAccount: string; StandardAccountPass: string };
  before(function () {
    cy.fixture('personal-automation-account.json').then((fdata) => {
      accountData = fdata;
    });

    cy.fixture('setup-data').then((fdata) => {
      data = fdata;
      cy.visit(data.TestURL);
    });
  });

  beforeEach(function () {
    // AWBW answers 429 to page loads in quick succession: space the cases out
    // eslint-disable-next-line cypress/no-unnecessary-waiting -- rate limit, see above
    cy.wait(20000);
    cy.visit(data.TestURL);
    cy.loginFrontend(accountData.StandardAccount, accountData.StandardAccountPass);
  });

  // Resign each started game, even after a failure, so no game is left active
  let startedGame: string | undefined;
  afterEach(function () {
    if (startedGame) {
      cy.resignGame(data.TestURL, startedGame, accountData.StandardAccountPass);
    }
    startedGame = undefined;
  });

  const attack = ({ from, to }: Attack) => cy.attackInPlace(from[0], from[1], to[0], to[1]);

  CASES.forEach((c) => {
    it(c.title, function () {
      const mapId = data[c.mapKey];
      if (!mapId) {
        this.skip();
      }
      const sturm = c.co === STURM;
      const uuid = uuidv4();
      cy.createGameWithFunds(data.TestURL, uuid, `maps_id=${mapId}`, 1000, 0).then(
        (gameID: string) => {
          // OS (the creator) is Andy, BM casts the power
          cy.joinAgainAsAnotherCountry(data.TestURL, gameID);
          cy.setCOs(data.TestURL, gameID, [ANDY, c.co]);
          cy.startGame(data.TestURL, gameID);
          cy.then(() => (startedGame = gameID));
          cy.contains(uuid).should('be.visible');
          cy.enterGame(data.TestURL, uuid);

          // The map has the units this case expects
          [...PEN, ...(sturm ? STURM_PEN : []), ...c.units].forEach((u) => {
            cy.unitNameAt(u.x, u.y).should('equal', u.unit);
          });

          // Day 1, OS: the Bombers hit BM's Neotanks
          OS_PEN_ATTACKS.forEach(attack);
          cy.endTurn();
          cy.reloadGame();

          // Day 1, BM: this case's setup, then the Fighters shoot the Bombers down
          c.setup.forEach(attack);
          [...BM_PEN_ATTACKS, ...(sturm ? STURM_PEN_ATTACKS : [])].forEach(attack);
          c.hpBefore.forEach(({ at, hp }) => {
            cy.displayedHpAt(at[0], at[1]).should('be.oneOf', hp);
          });
          PEN_COLUMNS.forEach((x) => {
            cy.noUnitNamedAt(x, 11, 'Bomber');
          });

          cy.reloadGame();
          cy.activatePower(c.power);
          cy.missileTargets().should('deep.equal', c.targets);
          c.hpAfter.forEach(({ at, hp }) => {
            cy.displayedHpAt(at[0], at[1]).should('equal', hp);
          });
        }
      );
    });
  });
});
