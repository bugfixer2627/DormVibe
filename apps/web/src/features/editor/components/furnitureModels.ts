type Vector = [number, number, number];
type Shape = "box" | "round" | "shade" | "leaf";
export type FurniturePart = { center: Vector; size: Vector; color: string; shape: Shape };

const wood = "#967456";
const leg = "#45413c";
const linen = "#f5eee0";
const brass = "#b69c72";

function box(center: Vector, size: Vector, color: string, shape: Shape = "box"): FurniturePart {
  return { center, size, color, shape };
}

function feet(height: number, color = leg) {
  return [-0.42, 0.42].flatMap((x) => [-0.40, 0.40].map((z) =>
    box([x, height / 2, z], [.10, height, .12], color)));
}

function sofa(id: string, color: string) {
  const sectional = id === "sofa-grey";
  return [
    ...feet(.19, wood),
    box([0, .28, 0], [.98, .22, .94], color),
    box([0, .69, -.404], [1, .62, .192], color),
    ...[-.449, .449].map((x) => box([x, .54, .018], [.102, .44, .94], color)),
    ...[-.203, .203].map((x) => box([x, .456, sectional && x > 0 ? .075 : -.025],
      [.39, .18, sectional && x > 0 ? .85 : .65], color)),
    ...[-.203, .203].map((x) => box([x, .735, -.28], [.375, .39, .115], color)),
    box([-.35, .72, -.19], [.13, .2, .13], linen, "leaf"),
  ];
}

function bed(id: string, color: string) {
  const platform = id === "bed-platform";
  return [
    ...feet(.20),
    box([0, .28, 0], [1, .22, .99], platform ? color : wood),
    box([0, .52, .025], [.94, .28, .94], linen),
    box([0, .50, -.474], [1, 1, .052], platform ? color : wood),
    box([0, .685, .192], [.947, .08, .598], platform ? "#96a59f" : "#a8a69a"),
    ...(id === "bed-single" ? [0] : [-.225, .225]).map((x) =>
      box([x, .734, -.298], [.40, .20, .23], "#fff8eb", "leaf")),
  ];
}

function desk(id: string, color: string) {
  if (id === "desk-corner") {
    return [
      box([0, .943, -.29], [1, .114, .42], color),
      box([.325, .943, .207], [.35, .114, .586], color),
      ...[[-.43, -.42], [-.43, -.15], [.425, -.42], [.425, .42], [.215, .42]].map(([x, z]) =>
        box([x!, .456, z!], [.085, .912, .10], leg)),
    ];
  }
  return [...feet(.89, id === "desk-white" ? "#757a76" : wood),
    box([0, .941, 0], [1, .118, 1], color),
    box([0, .78, -.385], [.85, .24, .12], color)];
}

function chair(id: string, color: string) {
  const armchair = id === "chair-pink";
  return [...feet(.43, armchair ? wood : color),
    box([0, .48, .028], [.96, .14, .91], color),
    ...[-.37, .37].map((x) => box([x, .671, -.43], [.12, .58, .12], color)),
    box([0, .819, -.413], [1, .362, .174], color),
    ...(armchair ? [-.43, .43].map((x) => box([x, .626, .017], [.14, .24, .92], color)) : []),
  ];
}

function casework(id: string, category: string, color: string) {
  const shelf = category === "shelf";
  const wardrobe = category === "wardrobe";
  return [
    box([0, .055, 0], [1, .11, .95], color),
    box([0, .954, 0], [1, .092, 1], color),
    box([0, .51, -.446], [.94, .82, .108], shelf ? wood : color),
    ...[-.454, .454].map((x) => box([x, .518, 0], [.092, .87, .96], color)),
    ...(shelf ? [.31, .52, .73].map((y) => box([0, y, .016], [.92, .047, .90], color)) : []),
    ...(wardrobe ? [-.228, .228].flatMap((x) => [
      box([x, .524, .431], [.443, .819, .09], color),
      box([x > 0 ? .068 : -.068, .505, .486], [.033, .11, .028], brass),
    ]) : []),
    ...(!shelf && !wardrobe ? (id === "bedside-table" ? [.68] : [.25, .50, .75]).flatMap((y) => [
      box([0, y, .431], [.888, .204, .09], color),
      box([0, y, .486], [.23, .031, .028], leg),
    ]) : []),
  ];
}

function lamp(id: string, color: string) {
  if (id === "pendant-light") {
    return [box([0, .81, 0], [.10, .38, .10], leg, "round"),
      box([0, .32, 0], [1, .64, 1], color, "shade")];
  }
  const desktop = id === "desk-lamp";
  const z = desktop ? -.16 : 0;
  return [box([0, .045, z], [1, .09, desktop ? .58 : 1], brass, "round"),
    box([0, .44, z], [.095, .78, .095], leg, "round"),
    ...(desktop ? [box([0, .842, -.016], [.09, .055, .37], leg)] : []),
    box([0, .861, desktop ? .19 : 0], [1, .278, desktop ? .62 : 1], color, "shade")];
}

/** Each primitive uses unit geometry. These bounds are in catalogue-local space. */
export function furnitureParts(id: string, category: string, color: string): FurniturePart[] {
  switch (category) {
    case "sofa": return sofa(id, color);
    case "bed": return bed(id, color);
    case "desk":
    case "table": return desk(id, color);
    case "chair": return chair(id, color);
    case "storage":
    case "shelf":
    case "wardrobe": return casework(id, category, color);
    case "lamp": return lamp(id, color);
    case "rug": return [box([0, .43, 0], [1, .86, 1], color, "round"),
      box([0, .93, 0], [.92, .14, .92], "#d193ae", "round")];
    case "decor":
      if (id === "plant-large") return [
        box([0, .17, 0], [.70, .34, .70], "#a66f53", "round"),
        box([0, .5, 0], [.045, .63, .045], "#547247", "round"),
        ...[-.23, .23].map((x) => box([x, .62, .09], [.49, .27, .54], color, "leaf")),
        box([0, .82, -.22], [.63, .36, .56], "#528c62", "leaf"),
      ];
      if (id === "mirror-full") return [
        box([0, .5, 0], [1, 1, .65], wood),
        box([0, .51, .32], [.89, .918, .36], "#afc6c7"),
      ];
      break;
  }
  return [box([0, .5, 0], [1, 1, 1], color)];
}
