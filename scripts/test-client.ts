import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { Project } from '../src/shared/tibia/core/index.ts'
import { encodePng } from '../src/shared/tibia/core/image/png.ts'

const clients = [
  'D:/projects/ot-project/reference/tibia-740',
  'D:/projects/ot-project/reference/tibia-772'
]

mkdirSync('tmp-test', { recursive: true })

for (const dir of clients) {
  const dat = new Uint8Array(readFileSync(`${dir}/Tibia.dat`))
  const spr = new Uint8Array(readFileSync(`${dir}/Tibia.spr`))
  const project = Project.open(dat, spr)
  console.log(
    dir,
    '=>',
    project.label,
    JSON.stringify(project.counts()),
    'sprites:',
    project.spr.count,
    'features:',
    project.features
  )
  const firstItem = project.get('item', 100)
  const firstOutfit = project.get('outfit', 1)
  const firstEffect = project.get('effect', 1)
  console.log('  item100 sprites:', firstItem?.groups[0]?.sprites.slice(0, 4), 'flags:', Object.keys(firstItem?.flags ?? {}).slice(0, 6))
  console.log('  outfit1:', firstOutfit?.groups[0]?.width, firstOutfit?.groups[0]?.height, firstOutfit?.groups[0]?.layers, firstOutfit?.groups[0]?.patternX, firstOutfit?.groups[0]?.patterns ?? '', firstOutfit?.groups[0]?.frames)
  console.log('  effect1:', firstEffect?.groups[0]?.sprites.slice(0, 3))
  const spriteId = firstEffect?.groups[0]?.sprites[0] || firstItem?.groups[0]?.sprites[0]
  if (spriteId) {
    const pixels = project.spr.getPixels(spriteId)
    let visible = 0
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) visible++
    console.log('  sprite', spriteId, 'visible pixels:', visible, 'sample:', Array.from(pixels.slice(0, 8)))
  }
  const compiled = project.compile()
  writeFileSync(`tmp-test/${project.label}-compiled.dat`, compiled.dat)
  writeFileSync(`tmp-test/${project.label}-compiled.spr`, Buffer.concat(compiled.spr.map((p) => Buffer.from(p))))
  const reopened = Project.open(compiled.dat, new Uint8Array(readFileSync(`tmp-test/${project.label}-compiled.spr`)))
  console.log('  recompiled =>', reopened.label, reopened.counts())

  const sheet = project.get('outfit', 1)
  if (sheet) {
    const { renderSheet } = await import('../src/shared/tibia/core/render.ts')
    const image = renderSheet(sheet, project.spr, 0)
    writeFileSync(`tmp-test/outfit-1-${project.label}.png`, encodePng(image))
    console.log('  outfit sheet:', image.width, 'x', image.height)
  }
}
