<script setup lang="ts">
/**
 * Dice that tumble in and land on their values, drawn as bodies like the clickdummy's dice (d4
 * tetrahedron, d6 cube, d8 octahedron, d10/d100 trapezohedron, d12 dodecahedron, d20 icosahedron):
 * the visible faces lit from the top left, a sheen on the front face with the engraved number,
 * golden edges and a soft shadow. They roll in from the side with a bounce while their faces
 * flicker, when shown and on every new `rollKey`; dropped dice (the other d20 of advantage, the
 * lowest of 4d6) fade once settled. `tone` colours a natural 20 gold and a natural 1 red.
 * `settled` follows when all dice lie still (at once with reduced motion). Purely visual
 * (`aria-hidden`): the roll itself is decided before and told by the page.
 */
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from "vue";

import { gsap, motionEase } from "@/core/motion/gsap";
import { useReducedMotion } from "@/core/motion/reducedMotion";

export type ShownDie = { sides: number; value: number; dropped?: boolean };
export type DiceTone = "critical" | "fumble";

const props = withDefaults(defineProps<{ dice: readonly ShownDie[]; rollKey: number; size?: "lg" | "sm"; tone?: DiceTone }>(), {
  size: "lg",
  tone: undefined,
});
const emit = defineEmits<{ settled: [] }>();

type Point = [number, number];
type Body = { front: Point[]; faces: Point[][]; number: Point; fontSize: number };

const polar = (radius: number, degrees: number, cx = 50, cy = 50): Point => [
  cx + radius * Math.cos((degrees * Math.PI) / 180),
  cy + radius * Math.sin((degrees * Math.PI) / 180),
];

/** The visible faces of each body in a 100 × 100 box: the front face carries the number. */
function bodyOf(sides: number): Body {
  switch (sides) {
    case 4: {
      const a: Point = [50, 5];
      const b: Point = [95, 86];
      const c: Point = [5, 86];
      const d: Point = [60, 92];
      return { front: [a, d, c], faces: [[a, b, d]], number: [40, 66], fontSize: 26 };
    }
    case 6: {
      const a: Point = [8, 30];
      const b: Point = [70, 30];
      const c: Point = [70, 92];
      const d: Point = [8, 92];
      const e: Point = [30, 8];
      const f: Point = [92, 8];
      const g: Point = [92, 70];
      return { front: [a, b, c, d], faces: [[a, e, f, b], [b, f, g, c]], number: [39, 63], fontSize: 36 };
    }
    case 8: {
      const [o0, o1, o2, o3]: Point[] = [[50, 3], [95, 50], [50, 97], [5, 50]];
      const [f0, f1, f2]: Point[] = [[50, 16], [82, 68], [18, 68]];
      return {
        front: [f0!, f1!, f2!],
        faces: [[o0!, o1!, f1!, f0!], [o0!, f0!, f2!, o3!], [f1!, o1!, o2!], [f2!, f1!, o2!], [o3!, f2!, o2!]],
        number: [50, 53],
        fontSize: 26,
      };
    }
    case 10:
    case 100: {
      const [o0, o1, o2, o3, o4, o5]: Point[] = [[50, 3], [96, 40], [90, 64], [50, 97], [10, 64], [4, 40]];
      const [f0, f1, f2, f3]: Point[] = [[50, 14], [76, 46], [50, 82], [24, 46]];
      return {
        front: [f0!, f1!, f2!, f3!],
        faces: [[o0!, o1!, f1!, f0!], [o5!, o0!, f0!, f3!], [o1!, o2!, o3!, f2!, f1!], [o5!, f3!, f2!, o3!, o4!]],
        number: [50, 47],
        fontSize: sides === 100 ? 19 : 24,
      };
    }
    case 12: {
      const outline = Array.from({ length: 10 }, (_, index) => polar(47, -90 + index * 36, 50, 52));
      const front = Array.from({ length: 5 }, (_, index) => polar(24, -90 + index * 72, 50, 53));
      return {
        front,
        faces: front.map((corner, index) => [corner, outline[2 * index]!, outline[2 * index + 1]!, outline[(2 * index + 2) % 10]!, front[(index + 1) % 5]!]),
        number: [50, 55],
        fontSize: 24,
      };
    }
    default: {
      const [h0, h1, h2, h3, h4, h5]: Point[] = [[50, 3], [92, 27], [92, 73], [50, 97], [8, 73], [8, 27]];
      const [t0, t1, t2]: Point[] = [[50, 19], [78, 70], [22, 70]];
      return {
        front: [t0!, t1!, t2!],
        faces: [
          [h0!, h1!, t0!],
          [h1!, t1!, t0!],
          [h1!, h2!, t1!],
          [h2!, h3!, t1!],
          [h3!, t2!, t1!],
          [h3!, h4!, t2!],
          [h4!, h5!, t2!],
          [h5!, t0!, t2!],
          [h5!, h0!, t0!],
        ],
        number: [50, 55],
        fontSize: 25,
      };
    }
  }
}

const points = (list: readonly Point[]) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
const centre = (list: readonly Point[]): Point => [
  list.reduce((sum, point) => sum + point[0], 0) / list.length,
  list.reduce((sum, point) => sum + point[1], 0) / list.length,
];
/** Light from the top left: faces turned that way brighten, the others darken (−1 … 1). */
const LIGHT: Point = [-0.6, -0.8];

function drawingOf(sides: number) {
  const body = bodyOf(sides);
  const middle = centre(body.front);
  return {
    front: points(body.front),
    number: body.number,
    fontSize: body.fontSize,
    faces: body.faces.map((face) => {
      const [x, y] = centre(face);
      const dx = x - middle[0];
      const dy = y - middle[1];
      const length = Math.hypot(dx, dy) || 1;
      return { points: points(face), light: (dx * LIGHT[0] + dy * LIGHT[1]) / length };
    }),
  };
}

const id = useId();
const drawings = computed(() => props.dice.map((die) => drawingOf(die.sides)));
const fontSizeOf = (index: number, text: number) => {
  const digits = String(text).length;
  return (drawings.value[index]?.fontSize ?? 25) * (digits >= 4 ? 0.62 : digits === 3 ? 0.78 : 1);
};

const reduced = useReducedMotion();
const root = ref<HTMLElement>();
const faces = ref<number[]>([]);
const still = ref(true);
let context: gsap.Context | undefined;

function roll(): void {
  context?.revert();
  faces.value = props.dice.map((die) => die.value);
  if (reduced.value || !root.value || props.dice.length === 0) {
    still.value = true;
    emit("settled");
    return;
  }
  still.value = false;
  const flicker = { step: 0 };
  context = gsap.context(() => {
    const dice = gsap.utils.toArray<HTMLElement>("[data-die]");
    const timeline = gsap.timeline({
      onComplete: () => {
        faces.value = props.dice.map((die) => die.value);
        still.value = true;
        emit("settled");
      },
    });
    timeline.fromTo(
      dice,
      { x: () => gsap.utils.random(-140, -60), rotation: () => gsap.utils.random(-720, -360), scale: 0.7, opacity: 0 },
      { x: 0, rotation: () => gsap.utils.random(-8, 8), scale: 1, opacity: 1, duration: 0.8, ease: motionEase("out"), stagger: 0.05 },
      0,
    );
    timeline.fromTo(dice, { y: -36 }, { y: 0, duration: 0.8, ease: "bounce.out", stagger: 0.05 }, 0);
    timeline.to(
      flicker,
      {
        step: 12,
        duration: 0.65,
        ease: "none",
        snap: { step: 1 },
        onUpdate: () => {
          faces.value = props.dice.map((die) => Math.floor(Math.random() * die.sides) + 1);
        },
      },
      0,
    );
  }, root.value);
}

onMounted(roll);
watch(() => props.rollKey, roll, { flush: "post" });
onBeforeUnmount(() => context?.revert());
</script>

<template>
  <div
    ref="root"
    class="flex flex-wrap items-center justify-center"
    :class="size === 'lg' ? 'gap-3' : 'gap-1'"
    aria-hidden="true"
  >
    <span
      v-for="(die, index) in dice"
      :key="`${rollKey}-${index}`"
      data-die
      class="relative inline-block shrink-0"
      :class="size === 'lg' ? 'size-20' : 'size-6'"
    >
      <svg
        viewBox="-4 -4 108 112"
        class="die absolute inset-0 size-full overflow-visible"
        :class="[still && !die.dropped && tone ? tone : '', { dropped: still && die.dropped }]"
      >
        <defs>
          <radialGradient
            :id="`${id}-sheen-${index}`"
            cx="30%"
            cy="22%"
            r="85%"
          >
            <stop
              offset="0"
              class="sheen-light"
              stop-opacity=".42"
            />
            <stop
              offset=".45"
              class="sheen-light"
              stop-opacity=".08"
            />
            <stop
              offset="1"
              class="sheen-dark"
              stop-opacity=".18"
            />
          </radialGradient>
          <filter
            :id="`${id}-shadow-${index}`"
            x="-30%"
            y="-30%"
            width="160%"
            height="170%"
          >
            <feDropShadow
              dx="1.5"
              dy="4"
              stdDeviation="3"
              class="shadow"
              flood-opacity=".45"
            />
          </filter>
        </defs>
        <g
          v-if="drawings[index]"
          :filter="`url(#${id}-shadow-${index})`"
        >
          <g
            v-for="(face, faceIndex) in drawings[index].faces"
            :key="faceIndex"
          >
            <polygon
              :points="face.points"
              class="body"
              stroke-width="1.6"
              stroke-linejoin="round"
            />
            <polygon
              :points="face.points"
              :class="face.light > 0 ? 'lit' : 'shaded'"
              :fill-opacity="Math.abs(face.light) * (face.light > 0 ? 0.32 : 0.42)"
            />
          </g>
          <polygon
            :points="drawings[index].front"
            class="body"
            stroke-width="2"
            stroke-linejoin="round"
          />
          <polygon
            :points="drawings[index].front"
            :fill="`url(#${id}-sheen-${index})`"
          />
        </g>
        <g
          v-if="drawings[index]"
          :font-size="fontSizeOf(index, faces[index] ?? die.value)"
          text-anchor="middle"
          dominant-baseline="central"
          class="num font-heading font-bold"
        >
          <text
            :x="drawings[index].number[0] - 0.8"
            :y="drawings[index].number[1] - 0.8"
            class="engraving"
            fill-opacity=".55"
          >{{ faces[index] ?? die.value }}</text>
          <text
            :x="drawings[index].number[0]"
            :y="drawings[index].number[1]"
            class="figure"
          >{{ faces[index] ?? die.value }}</text>
        </g>
      </svg>
    </span>
  </div>
</template>

<style scoped>
.die {
  --die-body: var(--color-primary);
  --die-edge: var(--color-gold-light);
  --die-figure: var(--color-parchment-card);
  --die-engraving: var(--color-navy-950);
  transition: opacity var(--motion-duration-base) var(--motion-ease-standard);
}
.die.critical {
  --die-body: var(--color-gold-light);
  --die-edge: var(--color-gold);
  --die-figure: var(--color-navy-950);
  --die-engraving: var(--color-parchment-card);
}
.die.fumble {
  --die-body: var(--color-danger);
}
.die.dropped {
  opacity: 0.35;
}
.body {
  fill: var(--die-body);
  stroke: var(--die-edge);
  transition: fill var(--motion-duration-base) var(--motion-ease-standard);
}
.lit {
  fill: var(--color-parchment-card);
}
.shaded {
  fill: var(--color-navy-950);
}
.sheen-light {
  stop-color: var(--color-parchment-card);
}
.sheen-dark {
  stop-color: var(--color-navy-950);
}
.shadow {
  flood-color: var(--color-navy-950);
}
.figure {
  fill: var(--die-figure);
}
.engraving {
  fill: var(--die-engraving);
}
</style>
