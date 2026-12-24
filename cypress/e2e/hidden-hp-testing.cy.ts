import { v4 as uuidv4 } from 'uuid';

// Tiles on test_maps/TestMapBlackBoat_01 (x, y from the top left)
const OS_BASE = { x: 2, y: 1 };
const SONJA = 18;

describe('hidden-hp-tests', () => {
  let data: { TestURL: string; BlackBoatMapId: string };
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
    cy.visit(data.TestURL);
    cy.loginFrontend(accountData.StandardAccount, accountData.StandardAccountPass);
  });

  // Resign each started game, even after a failure, so no game is left active. The test logs
  // out part way through, so log in again if it got that far
  let startedGame: string | undefined;
  afterEach(function () {
    if (startedGame) {
      const gameID = startedGame;
      // eslint-disable-next-line cypress/no-unnecessary-waiting -- AWBW rate-limits quick page loads
      cy.wait(3000);
      cy.visit(data.TestURL);
      cy.get('body').then(($body) => {
        if ($body.find('#login-button').length) {
          cy.loginFrontend(accountData.StandardAccount, accountData.StandardAccountPass);
        }
      });
      cy.resignGame(data.TestURL, gameID, accountData.StandardAccountPass);
    }
    startedGame = undefined;
  });

  // Sonja's units hide their HP from everyone but her own team: the page shows a "?" where
  // the HP would be. A guest is on nobody's team, so every unit of hers is hidden from them
  it("A guest sees a ? for the HP of Sonja's units when the game page loads", function () {
    if (!data.BlackBoatMapId) {
      this.skip();
    }
    const uuid = uuidv4();
    cy.createGameWithFunds(data.TestURL, uuid, `maps_id=${data.BlackBoatMapId}`, 1000, 12000).then(
      (gameID: string) => {
        cy.joinAgainAsAnotherCountry(data.TestURL, gameID);
        cy.setCOForAllPlayers(data.TestURL, gameID, SONJA);
        cy.startGame(data.TestURL, gameID);
        cy.then(() => (startedGame = gameID));
        cy.contains(uuid).should('be.visible');
        cy.enterGame(data.TestURL, uuid);

        // Day 1: put one of Sonja's units on the map
        cy.buildUnitAt(OS_BASE.x, OS_BASE.y, 'Infantry');

        // Look at the game as a guest. Setting up the game made many page loads in a few
        // seconds, and AWBW rate-limits quick page loads, so wait first
        // eslint-disable-next-line cypress/no-unnecessary-waiting -- rate limit, see above
        cy.wait(5000);
        cy.visit(data.TestURL);
        cy.logoutFrontend();
        cy.get('#login-button').should('be.visible');
        // eslint-disable-next-line cypress/no-unnecessary-waiting -- AWBW rate-limits quick page loads
        cy.wait(3000);
        cy.visit(`${data.TestURL}/game.php?games_id=${gameID}`);

        // The unit as the server drew it: its HP icon is the "?", and it is shown
        cy.unitAt(OS_BASE.x, OS_BASE.y)
          .find('.unit-ricon')
          .should('have.attr', 'src')
          .and('include', 'qhp');
        cy.unitAt(OS_BASE.x, OS_BASE.y).find('.unit-ricon').should('be.visible');
      }
    );
  });
});
