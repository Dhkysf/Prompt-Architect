/**
 * @license lucide v1.79.0 - ISC
 *
 * Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT).
 * All other copyright (c) for Lucide are held by Lucide Contributors 2022.
 *
 * This source code is licensed under the ISC license.
 * Generated subset by tools/gen_icons.js — do not edit by hand.
 */
(function () {
    "use strict";

    const DEFAULT_ATTRS = {
        xmlns: "http://www.w3.org/2000/svg",
        width: 24,
        height: 24,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": 2,
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
    };

    const ICONS = {
        "alert-circle": [
            [
                "circle",
                {
                    "cx": "12",
                    "cy": "12",
                    "r": "10"
                }
            ],
            [
                "line",
                {
                    "x1": "12",
                    "x2": "12",
                    "y1": "8",
                    "y2": "12"
                }
            ],
            [
                "line",
                {
                    "x1": "12",
                    "x2": "12.01",
                    "y1": "16",
                    "y2": "16"
                }
            ]
        ],
        "bot": [
            [
                "path",
                {
                    "d": "M12 8V4H8"
                }
            ],
            [
                "rect",
                {
                    "width": "16",
                    "height": "12",
                    "x": "4",
                    "y": "8",
                    "rx": "2"
                }
            ],
            [
                "path",
                {
                    "d": "M2 14h2"
                }
            ],
            [
                "path",
                {
                    "d": "M20 14h2"
                }
            ],
            [
                "path",
                {
                    "d": "M15 13v2"
                }
            ],
            [
                "path",
                {
                    "d": "M9 13v2"
                }
            ]
        ],
        "check-circle-2": [
            [
                "circle",
                {
                    "cx": "12",
                    "cy": "12",
                    "r": "10"
                }
            ],
            [
                "path",
                {
                    "d": "m16 9-5.5 5.5L8 12"
                }
            ]
        ],
        "copy": [
            [
                "rect",
                {
                    "width": "14",
                    "height": "14",
                    "x": "8",
                    "y": "8",
                    "rx": "2",
                    "ry": "2"
                }
            ],
            [
                "path",
                {
                    "d": "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"
                }
            ]
        ],
        "download": [
            [
                "path",
                {
                    "d": "M12 15V3"
                }
            ],
            [
                "path",
                {
                    "d": "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"
                }
            ],
            [
                "path",
                {
                    "d": "m7 10 5 5 5-5"
                }
            ]
        ],
        "eye": [
            [
                "path",
                {
                    "d": "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
                }
            ],
            [
                "circle",
                {
                    "cx": "12",
                    "cy": "12",
                    "r": "3"
                }
            ]
        ],
        "eye-off": [
            [
                "path",
                {
                    "d": "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"
                }
            ],
            [
                "path",
                {
                    "d": "M14.084 14.158a3 3 0 0 1-4.242-4.242"
                }
            ],
            [
                "path",
                {
                    "d": "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"
                }
            ],
            [
                "path",
                {
                    "d": "m2 2 20 20"
                }
            ]
        ],
        "history": [
            [
                "path",
                {
                    "d": "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"
                }
            ],
            [
                "path",
                {
                    "d": "M3 3v5h5"
                }
            ],
            [
                "path",
                {
                    "d": "M12 7v5l4 2"
                }
            ]
        ],
        "info": [
            [
                "circle",
                {
                    "cx": "12",
                    "cy": "12",
                    "r": "10"
                }
            ],
            [
                "path",
                {
                    "d": "M12 16v-4"
                }
            ],
            [
                "path",
                {
                    "d": "M12 8h.01"
                }
            ]
        ],
        "rotate-ccw": [
            [
                "path",
                {
                    "d": "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"
                }
            ],
            [
                "path",
                {
                    "d": "M3 3v5h5"
                }
            ]
        ],
        "x": [
            [
                "path",
                {
                    "d": "M18 6 6 18"
                }
            ],
            [
                "path",
                {
                    "d": "m6 6 12 12"
                }
            ]
        ]
    };

    function splitClasses(val) {
        if (typeof val === "string") return val.split(/\s+/).filter(Boolean);
        if (Array.isArray(val)) return val.filter(Boolean);
        return [];
    }

    function hasA11yAttr(attrs) {
        for (const k in attrs) {
            if (Object.prototype.hasOwnProperty.call(attrs, k) &&
                (k.startsWith("aria-") || k === "role" || k === "title") &&
                attrs[k] != null) {
                return true;
            }
        }
        return false;
    }

    function buildSvgNode(tag, attrs, children) {
        const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
        for (const k of Object.keys(attrs)) {
            el.setAttribute(k, String(attrs[k]));
        }
        if (Array.isArray(children)) {
            for (const child of children) {
                el.appendChild(buildSvgNode(child[0], child[1], child[2]));
            }
        }
        return el;
    }

    function createIcons(opts) {
        const cfg = opts || {};
        const icons = cfg.icons || ICONS;
        const nameAttr = cfg.nameAttr || "data-lucide";
        const extraAttrs = cfg.attrs || {};
        const root = cfg.root || document;

        for (const el of Array.from(root.querySelectorAll("[" + nameAttr + "]"))) {
            const name = el.getAttribute(nameAttr);
            if (name == null) continue;
            const nodes = Object.prototype.hasOwnProperty.call(icons, name) ? icons[name] : null;
            if (!nodes) {
                if (typeof console !== "undefined" && console.warn) {
                    console.warn("Icon not found: " + name);
                }
                continue;
            }

            const elAttrs = {};
            for (const attr of Array.from(el.attributes)) {
                elAttrs[attr.name] = attr.value;
            }

            const a11y = hasA11yAttr(elAttrs) ? {} : { "aria-hidden": "true" };
            const merged = Object.assign({}, DEFAULT_ATTRS, { "data-lucide": name }, a11y, extraAttrs, elAttrs);
            const classes = Array.from(new Set([
                "lucide",
                "lucide-" + name,
                ...splitClasses(elAttrs.class),
                ...splitClasses(extraAttrs.class)
            ]));
            if (classes.length > 0) merged.class = classes.join(" ");

            const svg = buildSvgNode("svg", merged, nodes);
            if (el.parentNode) el.parentNode.replaceChild(svg, el);
        }
    }

    window.lucide = { icons: ICONS, createIcons: createIcons };
})();
