import { expect, test } from '@playwright/test';
import { LANDMARKS } from '../../../packages/layers/src/landmarks';
import { open } from './helpers';

const TOWNS = ['Vilnius', 'Birštonas', 'Plungė'] as const;

for (const town of TOWNS) {
  test(`every landmark in ${town} opens a card that says how its height is known and names its sources`, async ({ page }) => {
    test.setTimeout(170_000);
    const landmarks = LANDMARKS.filter((landmark) => landmark.town === town);
    const errors = await open(page, `#${landmarks[0]!.site.latitude},${landmarks[0]!.site.longitude},${landmarks[0]!.distance}`);
    const card = page.locator('#card');
    for (const { name, localName, site, distance, height } of landmarks) {
      await page.evaluate((place) => (location.hash = place), `#${site.latitude},${site.longitude},${distance}`);
      // The name comes with the buildings of the place.
      await expect(page.locator('#focus-name'), name).toHaveText(name, { timeout: 20_000 });
      await page.locator('#focus-name').click();
      await expect(card.locator('#card-title')).toHaveText(name);
      await expect(card.locator('#card-truth')).toHaveText('Model');
      const facts = card.locator('#card-facts');
      await expect(facts).toContainText(localName);
      await expect(facts, name).toContainText(!height ? 'a guess' : height.from === 'published' ? `${height.metres} m` : height.from === 'photos and shadow' ? 'measured in photos and by its shadow' : 'an estimate from');
      const links = await card.locator('#card-sources a').evaluateAll((all) => all.map((link) => ({ to: (link as HTMLAnchorElement).href, says: link.textContent })));
      expect(links.length, name).toBeGreaterThan(2);
      for (const { to, says } of links) {
        expect(to, name).toMatch(/^https:\/\//);
        expect(says, name).toMatch(/\S/);
      }
      await page.locator('#card-close').click();
      await expect(card).toBeHidden();
    }
    expect(errors).toEqual([]);
  });
}
