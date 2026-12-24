import { CASES, PEN, STURM, STURM_PEN } from '../support/missile-cases';

// Makes the missile-power maps on your account: uploads each test map's terrain, predeploys
// its units with the map editor and writes the map ids into setup-data.json. Cases that
// already have an id are left alone, so this runs once per account.

const FILES: Record<string, string> = {
  MissileTieMapId: 'TestMapMissileTie_01_2026-11-29.txt',
  MissileBestMapId: 'TestMapMissileBest_01_2026-11-29.txt',
  MissileAirMapId: 'TestMapMissileAir_01_2026-11-29.txt',
  MissileRachelMapId: 'TestMapMissileRachel_01_2026-11-29.txt',
  MissileSturmMapId: 'TestMapMissileSturm_01_2026-11-29.txt',
  MissileFloorMapId: 'TestMapMissileFloor_01_2026-11-29.txt',
};

describe('missile-maps-setup', () => {
  it('uploads the missile maps and places their units', function () {
    cy.fixture('setup-data').then((data: Record<string, string> & { TestURL: string }) => {
      const todo = CASES.filter((c) => !data[c.mapKey]);
      if (!todo.length) {
        this.skip();
      }
      cy.fixture('personal-automation-account.json').then((a) => {
        cy.visit(data.TestURL);
        cy.loginFrontend(a.StandardAccount, a.StandardAccountPass);
        todo.forEach((c, i) => {
          // AWBW answers 429 to page loads in quick succession: one map every 15 s.
          // eslint-disable-next-line cypress/no-unnecessary-waiting -- rate limit, see above
          if (i > 0) cy.wait(15000);
          const name = `Missile${c.mapKey.replace(/^Missile|MapId$/g, '')}_${i + 1}`;
          cy.uploadTestMap(data.TestURL, `test_maps/${FILES[c.mapKey]}`, name).then((id) => {
            expect(id, `map id for ${name}`).to.match(/^\d+$/);
            const units = [...PEN, ...(c.co === STURM ? STURM_PEN : []), ...c.units];
            // eslint-disable-next-line cypress/no-unnecessary-waiting -- AWBW rate-limits quick page loads
            cy.wait(3000);
            cy.placeUnitsInEditor(data.TestURL, id, units);
            data[c.mapKey] = id;
            cy.writeFile('cypress/fixtures/setup-data.json', JSON.stringify(data, null, 2) + '\n');
          });
        });
      });
    });
  });
});
