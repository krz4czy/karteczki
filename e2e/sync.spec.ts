import { expect, test } from '@playwright/test'

test('telefon i tablet widzą litery i kreskę na żywo', async ({ browser }) => {
  const room = `e2e-${Date.now().toString(36)}`
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const tablet = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const phonePage = await phone.newPage()
  const tabletPage = await tablet.newPage()
  await phonePage.goto(`/?pokoj=${room}&pin=2580&tryb=telefon&imie=Ala`)
  await tabletPage.goto(`/?pokoj=${room}&pin=2580&tryb=tablet&imie=Bartek`)
  await expect(phonePage.getByTestId('status')).toContainText('Na żywo')
  await expect(tabletPage.getByTestId('status')).toContainText('Na żywo')

  await phonePage.getByTestId('add-note').click()
  const writer = phonePage.getByTestId('sheet-text')
  const reader = tabletPage.getByTestId('note-text')
  await expect(writer).toBeVisible()
  await writer.click()
  for (const letter of ['M', 'l', 'e', 'k', 'o']) {
    await phonePage.keyboard.type(letter)
    await expect(reader).toHaveValue(new RegExp(`${letter}$`))
  }
  await phonePage.keyboard.press('Backspace')
  await expect(reader).toHaveValue('Mlek')

  await tabletPage.getByTestId('note-text').click()
  await tabletPage.keyboard.type('!')
  await expect(writer).toHaveValue('Mlek!')

  await phonePage.getByRole('button', { name: 'Rysunek' }).click()
  const pad = phonePage.getByTestId('draw-layer')
  const box = await pad.boundingBox()
  if (!box) throw new Error('brak płótna')
  await phonePage.mouse.move(box.x + 40, box.y + 50)
  await phonePage.mouse.down()
  await phonePage.mouse.move(box.x + 120, box.y + 90, { steps: 8 })
  await phonePage.mouse.move(box.x + 180, box.y + 140, { steps: 8 })
  await phonePage.mouse.up()
  await expect(tabletPage.getByTestId('ink-stroke').first()).toBeVisible()
  const points = await tabletPage.getByTestId('ink-stroke').first().getAttribute('points')
  expect(points?.split(' ').filter(Boolean).length).toBeGreaterThan(4)

  await phone.close()
  await tablet.close()
})
