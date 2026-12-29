// Original illustrations for the street displays. The middle 500 rows
// survive the crop on a 2:1 LED screen. Margins carry colour, never copy.
import { pathOf } from "./city/text.ts";
import { Dice } from "./city/data.ts";

const caption = (s: string, x: number, y: number, width: number, height: number, ink: string, font = 2, vertical = false) =>
  `<path fill="${ink}" d="${pathOf(s, x, y, width, height, font, { v: vertical })}"/>`;
const circle = (x: number, y: number, r: number, colour: string, opacity = 1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${colour}" opacity="${opacity}"/>`;
const fill = (name: string, colours: string[], dx = 0, dy = 1) =>
  `<linearGradient id="${name}" x1="0" y1="0" x2="${dx}" y2="${dy}">${colours.map((c, i) =>
    `<stop offset="${i / (colours.length - 1)}" stop-color="${c}"/>`).join("")}</linearGradient>`;

function soda() {
  const d = new Dice(937, 12), white = "#fcfaf3", dark = "#0f4068", foil = "url(#foil)";
  let s = `<defs>${fill("air", ["#eddaf3","#a7c6f5","#56acd8","#2884c0"], 1, 0.13)}
    ${fill("can", ["#7b202e","#df233f","#f37885","#f13056","#d31038","#a91335","#dd2137"],1,0)}
    ${fill("foil", ["#585966","#fefaf4","#667684","#f6fbfe","#7c8696","#c5cbd7"],1,0)}</defs>
    <rect width="1024" height="1024" fill="url(#air)"/>
    <ellipse cx="726" cy="709" rx="142" ry="12" fill="#235176" opacity=".34"/>`;
  for (let i = 0; i < 61; i++) {
    const x = d.range(423, 994), y = d.range(199, 852), r = d.range(1, 17);
    s += `<circle cx="${x}" cy="${y}" r="${r}" stroke="#fffcf7" fill="none" opacity=".64" stroke-width="${r * 0.18}"/>`;
    s += circle(x - r * 0.32, y - r * 0.55, r * 0.18, white);
  }
  s += `<g transform="rotate(7 706 503)">
    <ellipse cx="706" cy="686" rx="93" ry="13" fill="${foil}"/>
    <path d="M616 328 Q616 348 599 361 L599 665 Q617 680 617 687 Q708 697 797 687 Q797 680 813 665 L813 361 Q797 348 797 328Z" fill="url(#can)"/>
    <rect x="611" y="317" rx="5" width="191" height="14" fill="${foil}"/>
    <path d="M603 366 Q707 373 808 366 M608 662 Q707 669 803 662" stroke="#fcb77d" stroke-width="4" fill="none"/>
    <path d="M608 569 Q668 606 805 529 L805 596 Q680 628 608 613Z" fill="#9e083d" opacity=".67"/>`;
  for (const [x, y, a] of [[651,414,27],[768,550,37],[639,591,17],[779,384,12]]) {
    for (let i = 0; i < 5; i++)
      s += circle(x + a * 0.62 * Math.sin(i * 1.257), y + a * 0.62 * Math.cos(i * 1.257), a * 0.44, "#ffbbad", 0.86);
    s += circle(x, y, a * 0.21, "#ffdd78");
  }
  s += caption("梅しずく", 707, 502, 65, 215, white, 4, true) +
    caption("U M E   S O D A", 706, 636, 144, 16, white) + "</g>";
  return s + caption("春、ひとくち。", 295, 461, 438, 63, dark, 4) +
    caption("しゅわっと、梅の香り。", 305, 542, 347, 28, dark, 3) +
    caption("S O R A    S P A R K L I N G", 265, 686, 309, 17, dark, 3);
}

function dusk() {
  const d = new Dice(438, 22);
  let s = `<defs>${fill("dusk", ["#251c62","#c53970","#fa4662","#ff7669","#202945"])}</defs>
    <rect width="1024" height="1024" fill="url(#dusk)"/>${circle(717, 546, 152, "#ff9575")}
    <path d="M0 649 L1024 649 V1024 H0Z" fill="#181f40"/>`;
  for (let x = -8; x < 1024; x += d.range(17, 37)) {
    const h = d.range(38, 133);
    s += `<path d="M${x} 676v-${h}h${d.range(21, 54)}v${h}Z" fill="#211f44"/>`;
    if (d.chance(0.37)) s += `<path d="M${x + 7} ${695 - h}h18" stroke="#ef866c" stroke-width="3"/>`;
  }
  return s + `<path d="M-12 695 Q264 649 379 582 Q590 639 839 592 Q966 577 1042 492 L1042 686H0Z" fill="#191b33"/>
    <path d="M499 646h21l-7-193 136 193h28L543 453l116 63 14-19-179-111Z" fill="#1e1a36"/>` +
    caption("夜を、聴こう。", 269, 416, 368, 46, "#fdd7b3", 6) +
    caption("NIGHT  SOUND    20:00", 276, 469, 346, 21, "#fcd2c3", 2);
}

function voyage() {
  const d = new Dice(79, 4);
  let s = `<defs>${fill("mountain", ["#121e51","#2b79ad","#93d5cd","#97d8cc","#005b72","#00283b"])}</defs>
    <rect width="1024" height="1024" fill="url(#mountain)"/>${circle(290, 366, 106, "#cfffe0", 0.68)}`;
  for (let k = 0; k < 6; k++) {
    const y = 499 + k * 62;
    let ridge = "", v = 0;
    for (let x = -16; x <= 1050; x += 4) {
      v = v * 0.92 + d.range(-7, 7);
      const height = 113 * Math.sin(x / 168 + k * 0.56) + 25 * Math.cos(x / 56 + k * 0.58);
      ridge += ` L${x} ${Math.round(y + v + height - (x % 12 === 0 ? d.range(3, 12) : 0))}`;
    }
    s += `<path d="M-20 980 ${ridge}V1024H0Z" fill="${["#559e9b","#2f777f","#61a860","#39815c","#0c5059","#082c43"][k]}"/>`;
  }
  return s + caption("風をさがして", 512, 491, 606, 88, "#f8f3d9", 4) +
    caption("K A Z E     T R A I L", 512, 580, 348, 25, "#ffffff");
}

function diner() {
  let s = `<rect width="1024" height="1024" fill="#ffdf95"/>`;
  for (let i = 0; i < 36; i++) s += `<path d="M347 529l-55 -860h111Z" fill="#ef8942" transform="rotate(${i * 10} 347 529)" opacity=".58"/>`;
  s += circle(315, 511, 217, "#ba3637") + circle(315, 511, 196, "#f7efcf") + circle(315, 511, 179, "#552a24");
  const d = new Dice(732, 15);
  for (let i = 0; i < 31; i++) {
    const y = 410 + i * 6;
    s += `<path d="M201 ${y} Q310 ${y + d.range(-60, 60)} 413 ${y + 13}" stroke="#ffd085" stroke-width="5" fill="none"/>`;
  }
  for (const [x,y] of [[395,503],[358,601]]) s += circle(x, y, 54, "#f8f3d8") + circle(x, y, 32, "#fc9c24");
  for (let i = 0; i < 44; i++) s += circle(d.range(209, 282), d.range(445, 576), 8, "#74aa41");
  return s + caption("海 老", 739, 422, 262, 125, "#9f2432", 6) + caption("らーめん", 736, 549, 385, 92, "#472423", 4) +
    caption("新登場   期間限定", 738, 659, 292, 34, "#9f2432", 2);
}
export const campaigns = { soda, dusk, voyage, diner };
