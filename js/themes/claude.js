tailwind.config = {
    theme: {
        extend: {
            fontFamily: {
                sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
                serif: ['Newsreader', 'Georgia', 'serif'],
                mono: ['JetBrains Mono', 'Consolas', 'Cascadia Mono', 'monospace'],
            },
            colors: {
                claude: {
                    bg: '#1c1b18',
                    surface: '#262521',
                    surfaceHover: '#2f2e29',
                    border: '#383630',
                    text: '#eceae4',
                    muted: '#a39f93',
                    accent: '#d97757',
                    accentText: '#e59073',
                    role: '#3b82f6',      // Blue
                    roleText: '#60a5fa',
                    task: '#d97757',      // Terracotta Orange
                    context: '#14b8a6',   // Teal
                    reasoning: '#ea580c', // Deep Orange
                    reasoningText: '#f97316',
                    stop: '#db2777',      // Magenta/Pink
                    stopText: '#f472b6',
                    output: '#9333ea',    // Purple
                    outputText: '#c084fc',
                }
            }
        }
    }
};
