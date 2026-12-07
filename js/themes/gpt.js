tailwind.config = {
    theme: {
        extend: {
            fontFamily: {
                sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
                mono: ['JetBrains Mono', 'Consolas', 'Cascadia Mono', 'monospace'],
            },
            colors: {
                gpt: {
                    bg: '#171717',
                    surface: '#212121',
                    surfaceHover: '#2a2a2a',
                    border: '#323232',
                    text: '#f3f3f3',
                    muted: '#9b9b9b',
                    accent: '#10a37f',
                    accentText: '#2dd4a8',
                    role: '#5b8def',           // Blue
                    objective: '#e04f3e',      // Coral Red
                    objectiveText: '#f26c5c',
                    scope: '#16a34a',          // Emerald Green
                    tone: '#f97316',           // Orange
                    structure: '#7c3aed',      // Purple
                    structureText: '#a78bfa',
                    tools: '#f472b6',          // Soft Pink
                    verbosity: '#eab308',      // Gold / Yellow
                    closing: '#22c55e',        // Bright Green
                }
            }
        }
    }
};
