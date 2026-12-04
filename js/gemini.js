window.PA.initPage({
    theme: "gemini",
    defaultFormat: "xml",
    fields: [
        { id: "field-role", key: "role", xmlTag: "role", mdHeading: "Role" },
        { id: "field-constraints", key: "constraints", xmlTag: "constraints", mdHeading: "Constraints" },
        { id: "field-output", key: "output", apiKey: "outputFormat", xmlTag: "output_format", mdHeading: "Output Format" },
        { id: "field-context", key: "context", xmlTag: "context", mdHeading: "Context" },
        { id: "field-task", key: "task", xmlTag: "task", mdHeading: "Task" },
        { id: "field-final", key: "final", apiKey: "finalInstruction", xmlTag: "final_instruction", mdHeading: "Final Instruction" }
    ],
    formats: {
        xml: {
            btnId: "formatXmlBtn",
            activeClass: "text-xs px-2.5 py-1 rounded-md bg-gemini-surfaceHover text-gemini-text font-medium transition cursor-pointer",
            inactiveClass: "text-xs px-2.5 py-1 rounded-md text-gemini-muted hover:text-gemini-text transition cursor-pointer",
            formatBlock: (field, val) => `<${field.xmlTag}>\n${val}\n</${field.xmlTag}>`
        },
        markdown: {
            btnId: "formatMdBtn",
            activeClass: "text-xs px-2.5 py-1 rounded-md bg-gemini-surfaceHover text-gemini-text font-medium transition cursor-pointer",
            inactiveClass: "text-xs px-2.5 py-1 rounded-md text-gemini-muted hover:text-gemini-text transition cursor-pointer",
            formatBlock: (field, val) => `## ${field.mdHeading}\n${val}`
        }
    },
    emptyText: "Your architected Gemini prompt will appear here once generated or edited...",
    emptyPrefix: "Your architected Gemini prompt",
    exampleMessage: "Loaded the Gemini prompt blueprint example.",
    copySuccessMessage: "Gemini master prompt copied to clipboard!",
    architectSuccessMessage: "Gemini Master Prompt architected across all 3 structural zones!",
    generateBtnLabel: "Architect Gemini Prompt",
    schemaName: "gemini_master_prompt",
    userPrompt: (userIdea) => `Architect a Gemini Master Prompt from this simple idea:\n\n"${userIdea}"`,
    systemPrompt: `You are a Principal Prompt Architect specializing in Google's official Gemini Prompt Design Strategies.
Your task is to convert a user's simple, brief prompt into an optimal 6-section Master Prompt specifically engineered for Gemini's attention and reasoning architecture:

ZONE 1: TOP — RULES THAT ANCHOR REASONING (or put in System Instruction)
1. "role": Short, specific persona definition ("You are a [expert role] for [domain]. You are precise, analytical, and prioritize [X] over [Y].").
2. "constraints": 3 crisp bullet points covering verbosity & tone, hard resource/technical boundaries, and gap handling ("If critical info is missing, ask once. Otherwise state your assumptions.").
3. "outputFormat": Exact structural shape of the answer (e.g. format type, exact per-item schema separated by middle dots '·', and a closing decision gate or summary).

ZONE 2: MIDDLE — DATA, NOT INSTRUCTIONS
4. "context": Clean, factual background assumptions and a bracketed placeholder for long user material (e.g., "Subject/Product: ...\nTeam/Scope: ...\nKey risks: ...\n[paste relevant docs, data, or code here]"). Pure data—do NOT put instructions here.

ZONE 3: BOTTOM — THE ASK
5. "task": One clear, concrete request referencing the context above (e.g., "Build a [deliverable] for this [subject]. Validate [core assumption] first, then get it ready to execute.").
6. "finalInstruction": MUST start with "Based on the context above:" followed by a reasoning anchor (plan first, check against constraints, then answer) and an explicit "Done when:" stop condition with measurable criteria.

Do NOT include XML tags or Markdown headers inside the JSON field values themselves—the application wraps them consistently. Keep the writing crisp, practical, and free of filler.`,
    example: {
        idea: "Build a 90-day launch plan for my AI task manager for founders with a 2-person team and lean budget.",
        role: "You are a senior go-to-market strategist for early-stage SaaS tools. You are precise, analytical, and prioritize traction speed over brand perfection.",
        constraints: "- Verbosity: medium. Tone: direct, founder-friendly.\n- Lean budget only: no paid ads above $500/month.\n- If critical info is missing, ask once. Otherwise state your assumptions.",
        output: "Weekly sprint plan. For each action:\nAction · Owner (Founder / Growth) · Risk addressed · Deliverable.\nEnd with a Launch Decision Gate (go / no-go criteria).",
        context: "Product: AI task manager for founders (25-40).\nTeam: 2 people (Founder + Growth marketer). 15-20 beta users.\nKey risks: Adoption, Retention, Positioning.\n[paste beta feedback, docs, or code here]",
        task: "Build a 90-day launch plan for this product. Validate the core messaging first, then get it launch-ready.",
        final: "Based on the context above: plan first, check every action against the constraints, then answer. Done when: 12 weeks, 3-4 actions per week, each linked to a risk."
    }
});
