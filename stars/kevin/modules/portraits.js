import { displayAsset } from './ui.js'

// Real camera frames. The outline controls which parts of the source are visible.
// Coordinates are in the original frame so the caption editor can use the same
// outline on a canvas. Keep the original face, even on the repaired sweatshirt.
export const portraits = [
  {
    file:'tee-source.webp', alt:'背着双肩包的凯文', width:480, height:570,
    outline:'M24 570L9 451Q30 434 54 430Q91 398 133 390Q116 365 111 311Q101 304 96 282Q76 248 83 224L86 224C51 110 125 43 193 32Q222 3 273 31C374 45 430 158 376 247Q378 272 352 307L341 333L326 369L345 370Q359 358 393 370Q432 384 440 416L480 437V570Z'
  },
  {
    file:'blue-source.webp', alt:'穿灰色卫衣的蓝发凯文', width:490, height:714
  },
  {
    file:'mint-original.jpg', alt:'穿黑色羽绒服的绿发凯文', width:960, height:1280, trim:360,
    outline:'M0 1280V1055Q21 967 116 924L206 874L254 847Q234 807 229 759Q235 711 298 673Q282 627 311 598Q296 491 373 445L399 425L383 430L416 408L406 408Q445 377 511 380Q578 379 609 413L602 420Q665 437 696 490Q721 540 716 608L707 633L694 649L697 639L675 665L679 653L656 681L649 708Q675 725 696 759Q770 783 766 851L747 869Q824 887 926 949L960 1030V1280Z'
  },
  {
    file:'hoodie-source.webp', alt:'穿棕色连帽衫的凯文', width:480, height:638,
    outline:'M0 638V497L7 494Q20 422 72 396Q40 307 63 302L48 194Q121 14 257 30Q317 31 339 83Q477 133 381 334Q396 329 385 369Q445 386 424 449L424 484L435 511L480 549V576L471 638Z'
  },
  {
    file:'faceoff-source.webp', alt:'黄绿发凯文的侧脸', width:736, height:928,
    outline:'M233 928Q253 860 332 810L336 768Q324 745 274 764Q225 773 211 730Q208 713 184 701Q170 698 176 677Q157 678 157 654L155 630Q96 644 103 594L123 514Q130 500 95 467Q-11 465 68 287Q95 198 168 167L203 147L252 111L346 83Q402 30 470 62Q570 55 636 169Q676 218 648 333L628 458L603 595L622 648Q682 648 736 680V928Z'
  }
]

export const albumPhotos = [...portraits]
// This portrait is already transparent. Keep the meme desk's uncut version separate.
albumPhotos[1] = {file:'blue-shirt.webp', alt:'穿灰色卫衣的蓝发凯文', width:718, height:724}
// Only the layer below the neck needs the version with the overprinted title removed.
albumPhotos[2] = {
  file:'arms.jpg', alt:'蓝绿发凯文眯着眼摊手', width:2880, height:2160,
  outline:'M1220 980Q1220 941 1202 884L1184 884L1193 911L1183 912L1189 888Q1109 845 1143 719L1124 672Q1110 590 1126 516L1095 532L1148 475L1110 480L1245 390L1155 398L1187 369L1155 374L1298 333L1222 325Q1370 322 1405 290Q1462 193 1627 253Q1765 336 1754 619Q1731 716 1696 760Q1733 769 1686 884L1661 911L1652 953L1649 931L1656 902L1594 1017L1571 1133Q1403 1148 1226 1026Z',
  body:'arms-clean.webp',
  bodyOutline:'M0 0H1000V965H1830V0H2880V2160H0Z'
}

export function photoFrame(p,id) {
  if (!p.outline) return `<img decoding="async" src="${displayAsset(p.file)}" width="${p.width}" height="${p.height}" alt="${p.alt}" draggable="false">`
  const layer = (file, path, key, cls = '') => `<svg class="frame-defs" width="0" height="0" aria-hidden="true"><defs>
    <clipPath id="${key}" clipPathUnits="objectBoundingBox">
      <path transform="scale(${1/p.width} ${1/p.height})" d="${path}"/>
    </clipPath></defs></svg>
    <img decoding="async" src="${displayAsset(file)}" class="${cls}" width="${p.width}" height="${p.height}" alt="${cls ? '' : p.alt}"
      draggable="false" style="clip-path:url(#${key});margin-top:${-(p.trim || 0)*100/p.width}%">`
  return (p.body ? layer(p.body,p.bodyOutline,id+'-body','sweatshirt') : '') + layer(p.file,p.outline,id)
}

export function drawFrame(ctx,img,sheet,width,height,body) {
  const {outline, trim = 0} = sheet
  ctx.save()
  ctx.scale(width / img.naturalWidth, height / (img.naturalHeight - trim))
  ctx.translate(0,-trim)
  if (body) {
    ctx.save()
    ctx.clip(new Path2D(sheet.bodyOutline))
    ctx.drawImage(body,0,0,sheet.width,sheet.height)
    ctx.restore()
  }
  if (outline) ctx.clip(new Path2D(outline))
  ctx.drawImage(img,0,0)
  ctx.restore()
}
