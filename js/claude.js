window.PA.initPage({
    theme: "claude",
    defaultFormat: "clean",
    fields: [
        { id: "field-role", key: "role", xmlTag: "role" },
        { id: "field-task", key: "task", xmlTag: "task" },
        { id: "field-context", key: "context", xmlTag: "context" },
        { id: "field-reasoning", key: "reasoning", xmlTag: "reasoning" },
        { id: "field-stop", key: "stop", apiKey: "stopConditions", xmlTag: "stop_conditions" },
        { id: "field-output", key: "output", xmlTag: "output_format" }
    ],
    formats: {
        clean: {
            btnId: "formatCleanBtn",
            activeClass: "text-xs px-2.5 py-1 rounded-md bg-claude-surfaceHover text-claude-text font-medium transition",
            inactiveClass: "text-xs px-2.5 py-1 rounded-md text-claude-muted hover:text-claude-text transition",
            formatBlock: (_field, val) => val
        },
        xml: {
            btnId: "formatXmlBtn",
            activeClass: "text-xs px-2.5 py-1 rounded-md bg-claude-surfaceHover text-claude-text font-medium transition",
            inactiveClass: "text-xs px-2.5 py-1 rounded-md text-claude-muted hover:text-claude-text transition",
            formatBlock: (field, val) => `<${field.xmlTag}>\n${val}\n</${field.xmlTag}>`
        }
    },
    emptyText: "Your architected master prompt will appear here once generated or edited...",
    emptyPrefix: "Your architected master prompt",
    exampleMessage: "Loaded the reference blueprint example.",
    copySuccessMessage: "Master prompt copied to clipboard!",
    architectSuccessMessage: "Master prompt architected across all 6 structural layers!",
    generateBtnLabel: "Architect Master Prompt",
    schemaName: "claude_master_prompt",
    userPrompt: (userIdea) => `Transform this simple user request into a 6-part structured Master Prompt:\n\n"${userIdea}"`,
    systemPrompt: `You are an elite Prompt Engineer specializing in Claude's structured prompt anatomy. 
Your job is to take a user's simple, brief prompt idea and expand it into a comprehensive, high-leverage Master Prompt strictly following these 6 distinct components:

1. "role": Define the expert persona, deep domain expertise, and a clear guiding trade-off/priority (e.g., "Act as a senior [role] with deep expertise in [domain]. Prioritize [X] over [Y].").
2. "task": State the exact concrete deliverable, target audience, core validation requirement, and final closing artifact (e.g., "Build a [deliverable] for [audience]. Validate [core element], end with a [final brief/summary].").
3. "context": Extrapolate realistic, high-signal background assumptions if the user didn't provide them, formatted cleanly starting with "Here's what I know:" followed by 4 concise bullet points (-Product/Subject, -Team/Scope, -Resources/Constraints, -Key Risks).
4. "reasoning": Define the quality bar and strategic thinking rule (e.g., "The goal is a crisp, [quality]-ready output. By locking in [key clarity] upfront and asking you to defend each step, the output will be truly actionable and [expert]-grade.").
5. "stopConditions": Define strict completion guardrails starting with "Only stop when:" followed by 3 specific, measurable completion criteria and a final verification gate.
6. "output": Define the exact structural format for every item/section starting with "Present as [format]. For each [unit]:" followed by 4 structured bullet points specifying exact fields (e.g., -Action/Element, -Owner/Category, -Risk/Criteria, -Rationale + Output).

Keep the tone sharp, executive, practical, and free of fluff. Every section should seamlessly connect to the others as one cohesive master prompt.`,
    example: {
        idea: "Build a 90-day launch plan for my new AI task manager for founders with a 2-person team and lean budget.",
        role: "Act as a senior go-to-market strategist with deep expertise launching early-stage SaaS tools. Prioritize traction speed over brand perfection.",
        task: "Build a 90-day launch plan for a new AI productivity tool for founders. Validate the core messaging, end with a launch-ready brief.",
        context: "Here’s what I know:\n-Product: AI task manager for founders (25-40).\n-Team: 2-person (Founder + Growth marketer).\n-Resources: Lean budget, 15-20 beta users.\n-Key Risks: Adoption, Retention, Positioning.",
        reasoning: "The goal is a crisp, launch-ready strategy. By locking in ICP clarity upfront and asking you to defend each step, the output will be truly actionable and founder-grade.",
        stop: "Only stop when:\n-A 12-week roadmap with 3-4 actions/week.\n-Every action links to the risk it addresses.\n-Plan ends with a final Launch Decision Gate.",
        output: "Present as a weekly sprint plan. For each action:\n-Action: The specific task to complete.\n-Owner: Founder, Growth lead, or Designer.\n-Risk: Adoption, Retention, or Positioning.\n-Rationale + Output: reasoning, deliverable."
    }
});
