tailwind.config = {
    theme: {
        extend: {
            fontFamily: {
                sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
                display: ['Plus Jakarta Sans', 'Segoe UI', 'system-ui', 'sans-serif'],
                mono: ['JetBrains Mono', 'Consolas', 'Cascadia Mono', 'monospace'],
            },
            colors: {
                gemini: {
                    bg: '#131314',
                    surface: '#1e1f20',
                    surfaceHover: '#28292a',
                    border: '#333537',
                    text: '#e3e3e3',
                    muted: '#9aa0a6',
                    blue: '#4285f4',
                    blueText: '#669df6',
                    purple: '#9b72cb',
                    purpleText: '#a982d6',
                    pink: '#d96570',
                    pinkText: '#e07781',
                    green: '#34a853',
                    yellow: '#fbbc04',
                    cyan: '#4fd1c5',
                }
            }
        }
    }
};
