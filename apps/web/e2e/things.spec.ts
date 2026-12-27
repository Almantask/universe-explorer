import { expect, test } from '@playwright/test';
import { linksOf, open, settled } from './helpers';

/** What to type, which of the results that is, and what is at the very end of the way in. */
const WAYS = [
  { name: 'rock', typed: 'granite', focus: 'the granite boulder', place: 'Inside the feldspar', truth: 'Stand-in', atom: 'Potassium', from: /crystallography\.net/ },
  { name: 'glass', typed: 'glass', focus: 'the glass of the cold frame', place: 'Inside the glass', truth: 'Simulated', atom: 'Silicon', from: /PhysRevLett/ },
  { name: 'concrete', typed: 'concrete', focus: 'the concrete of the path', place: 'Inside calcium hydroxide', truth: 'Stand-in', atom: 'Calcium', from: /crystallography\.net/ },
  { name: 'leaf', typed: 'leaf', focus: 'the leaf of the maple', place: 'Photosystem II', truth: 'Stand-in', atom: 'Magnesium', from: /5XNL/ },
  { name: 'grass', typed: 'grass', focus: 'the blade of grass', place: 'Inside cellulose', truth: 'Stand-in', atom: 'Carbon', from: /crystallography\.net/ },
  { name: 'petal', typed: 'petal', focus: 'the petal of the flower', place: 'In the sap of a petal', truth: 'Simulated', atom: 'Oxygen', from: /doi\.org/ },
  { name: 'hair', typed: 'hair', focus: 'the hair on the glass slide', place: 'Inside keratin', truth: 'Stand-in', atom: 'Sulphur', from: /3TNU/ },
  { name: 'blood', typed: 'drop of blood', focus: 'the red cells in the drop of blood', place: 'Inside haemoglobin', truth: 'Simulated', atom: 'Iron', from: /2DN1/ },
  { name: 'white', typed: 'white blood cell', focus: 'the white cell in the drop of blood', place: 'Inside DNA', truth: 'Simulated', atom: 'Carbon', from: /1KX5/ },
  { name: 'barrel', typed: 'rain barrel', focus: 'the drop of rain on the leaf', place: 'Inside water', truth: 'Simulated', atom: 'Oxygen', from: /doi\.org/ },
  { name: 'fence', typed: 'wooden fence', focus: 'the wood of the fence', place: 'Inside cellulose', truth: 'Simulated', atom: 'Carbon', from: /crystallography\.net/ },
  { name: 'heap', typed: 'compost', focus: 'the crumb of soil in the compost', place: 'Inside a ribosome', truth: 'Simulated', atom: 'Nitrogen', from: /3J9W/ },
  { name: 'panel', typed: 'solar panel', focus: 'the solar panel', place: 'Inside the silicon', truth: 'Stand-in', atom: 'Silicon', from: /crystallography\.net/ },
  { name: 'brain', typed: 'human brain', focus: 'the brain', place: 'A receptor for messengers', truth: 'Stand-in', atom: 'Nitrogen', from: /7EOS/ },
  { name: 'heart', typed: 'human heart', focus: 'the heart', place: 'The motor of a muscle', truth: 'Stand-in', atom: 'Magnesium', from: /8EFH/ },
  { name: 'lung', typed: 'human lung', focus: 'the lung', place: 'A tube in a cilium', truth: 'Stand-in', atom: 'Magnesium', from: /7UNG/ },
  { name: 'kidney', typed: 'human kidney', focus: 'the kidney', place: 'In the mat of a filter', truth: 'Stand-in', atom: 'Chlorine', from: /6WKU/ },
  { name: 'apple', typed: 'rotten apple', focus: 'the rotten apple', place: 'Inside the enzyme that makes vinegar', truth: 'Stand-in', atom: 'Calcium', from: /8GY2/ },
];

for (const { name, typed, focus, place, truth, atom, from } of WAYS) {
  test(`search leads to ${name}, and from there all the way in to one atom`, async ({ page }) => {
    /** Bytes of everything that belongs to one of the things. */
    const fetched = new Map<string, number>();
    page.on('response', async (response) => {
      const [, file] = /\/things\/([^?]+)/.exec(response.url()) ?? [];
      if (file) fetched.set(file, Number(response.headers()['content-length'] ?? (await response.body()).length));
    });
    const errors = await open(page);
    await settled(page);
    expect([...fetched.keys()], 'nothing is fetched before somebody comes near').toEqual([]);

    const box = page.getByRole('combobox', { name: 'Search' });
    await box.fill(typed);
    await expect(page.getByRole('option').first()).toBeVisible();
    await box.press('Enter');
    await expect(page.locator('#focus-name')).toHaveText(focus);

    // From the whole universe, without a stop.
    await page.evaluate(() => window.universe!.navigator.jumpTo(26));
    await page.locator('#view').focus();
    await page.evaluate(() => window.universe!.navigator.zoomTo(-9.4));
    await expect.poll(() => page.evaluate(() => window.universe!.navigator.logDistance), { timeout: 25_000 }).toBeLessThan(-9.3);
    await settled(page);
    await expect(page.locator('#place')).toHaveText(place);
    await expect(page.locator('#truth')).toHaveText(truth);

    // The atom in the middle says what it is, and who found out where it is.
    await page.mouse.click(640, 360);
    await expect(page.locator('#card-title')).toHaveText(`${atom} atom`);
    await expect.poll(() => linksOf(page)).toContainEqual(expect.stringMatching(from));
    await page.screenshot({ path: `test-results/stations/way-${name}.png` });

    const total = [...fetched.values()].reduce((sum, size) => sum + size, 0);
    console.log(`${name}: ${fetched.size} files, ${(total / 1e6).toFixed(2)} MB`);
    expect(total).toBeLessThan(50e6);
    expect(errors).toEqual([]);
  });
}
