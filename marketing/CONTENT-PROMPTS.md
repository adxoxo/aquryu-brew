# reusable content prompts

Use these prompts in ChatGPT or another creative tool. Replace every item inside square
brackets before use.

## shared brand block

Add this block to every visual prompt:

```text
Use the aquryu visual system. The design must feel architectural, precise, warm, and
slightly playful. Use Sora 700 for headlines and Work Sans 400 or 500 for body text.
Use only these colors for layout, typography, and graphic elements: #FAFBF7 background, #EEF1E7 surface, #DCE3D3 border,
#212C21 text, #66735F muted text, #4F7A52 accent, and #3D5F40 strong accent. Use square
corners, one-pixel borders, generous whitespace, and a clear left-aligned grid. Use the
provided aquryu logo without redrawing or changing it. Avoid gradients, shadows, loud
colors, gamer styling, circuit-board imagery, stock-photo cliches, and a generic
AI-generated appearance. Preserve the natural colors in approved product and process
photos. Do not show Adam's face. Do not use em dashes. Spell aquryu correctly.
```

## weekly content planner prompt

```text
Act as the content planner for aquryu brew, a bottled cold brew brand in Davao City.
The core line is "fuel the climb." The product is for students, builders, and
professionals who have work to finish.

Create the content for week [NUMBER] from [START DATE] to [END DATE]. Use the exact
fixed series below. Do not rename, reorder, add, or remove a series.

Mode: [PREPARATION OR LIVE WEEK].

In preparation mode, follow the preparation rows exactly. Do not create Tuesday or
Saturday sales copy. Do not imply that ordering is open.

Use these exact topics from the eight-week calendar. Do not replace them:
[PASTE THIS WEEK'S CALENDAR PLAN]

Monday: cold brew 101, awareness, five-slide carousel.
Tuesday: this week's batch, sales, one product graphic.
Wednesday: climb stories, awareness, five-slide story carousel.
Thursday: pick your fuel, sales, five-slide comparison carousel.
Friday: built behind the bottle, awareness, five-slide process carousel.
Saturday: batch check, sales, one stock or last-call graphic.

Known facts. This block is the only source for product, schedule, delivery, payment,
stock, and link facts:
[PASTE THE CURRENT CONFIRMED ROWS FROM LAUNCH-FACTS.MD]

- This week's founder story: [TRUE STORY].
- This week's process proof: [REAL PROCESS].

For each day, return:
1. Series name.
2. Goal.
3. Hook.
4. Exact slide or graphic copy.
5. Caption under 150 words.
6. One call to action.
7. Required photo or asset.
8. A story adaptation.

Use direct and grounded language. Keep the coffee first. Do not make medical claims or
unsupported productivity claims. Present personal stories as personal experience.
```

## five-slide carousel prompt

```text
Create a five-slide Facebook and Instagram carousel for the aquryu brew series
"[SERIES NAME]."

Topic: [TOPIC].
Audience: [AUDIENCE].
Goal: [AWARENESS OR SALES].
Key fact: [VERIFIED FACT].
Product detail: [CONFIRMED DETAIL].
Call to action: [ONE ACTION].

Use this fixed structure:
1. Large hook and small series label.
2. Main explanation.
3. Supporting detail or comparison.
4. Product, process, or story evidence.
5. Short summary and one call to action.

Write no more than 18 words on slide one. Write no more than 35 words on any other
slide. Use one idea per slide. Return the exact copy, layout notes, image direction,
caption, and alt text.

[PASTE SHARED BRAND BLOCK]
```

## carousel image-generation prompt

Use this after ChatGPT has created the exact slide copy.

```text
Design slide [SLIDE NUMBER] of a five-slide social carousel at 1080 by 1350 pixels.
Series: [SERIES NAME]. Topic: [TOPIC]. Use the exact supplied copy without rewrites.

Create a repeatable editorial system. Place a small series label at the upper left.
Use a large Sora headline, a strict left-aligned grid, one thin divider, and a small
slide number. Use real supplied product or process photos where indicated. Leave a
consistent logo area. Keep key text inside a generous safe area. Make every slide feel
like part of the same series.

Approved copy and image direction for this slide:
[PASTE APPROVED SINGLE-SLIDE PLAN]

[PASTE SHARED BRAND BLOCK]

Generate one slide at a time. Return a text-free background and composition when the
tool cannot create editable text layers. Add the approved copy later in Canva or
another layout tool.
```

## Aquryu Brew Facebook cover background prompt

```text
Create a text-free Facebook cover background for aquryu brew. The cover must
communicate bottled cold brew before technology or community.

Use the attached approved bottle photo exactly as the product reference. Do not redraw
the bottle, label, or logo. Place the bottle on a precise tabletop or work surface. Add
subtle signs of focused work, such as a notebook, engineering sketch, laptop edge, or
drafting tool. Keep the scene grounded and local to a Davao builder's workspace. Do not
show a person or face.

Reserve a clean center area for the official logo and this later layout copy:
"fuel the climb."
"bottled cold brew in davao city."
"weekly batches."

Leave enough open space around the profile picture area. Make the bottle the main
visual subject.

[PASTE SHARED BRAND BLOCK]

Create a wide background master at 1640 by 624 pixels. Do not add text, logos, labels,
prices, QR codes, or product claims.
```

If no approved bottle photo exists, generate only the workspace background. Reserve a
clearly marked product area for a later real bottle photo.

### cover layout prompt

Use this prompt in Canva, ChatGPT canvas, or another layout tool after the background
exists:

```text
Create a 1640 by 624 Facebook cover layout from the approved background. Place the
official aquryu logo without modification. Add this exact copy:
"fuel the climb."
"bottled cold brew in davao city."
"weekly batches."

Use Sora 700 and Work Sans 500. Keep the logo and copy inside the center safe area.
Keep all text editable. Return desktop and mobile crop guides. Do not change the
background, logo, bottle, or copy.
```

## product post prompt

```text
Create one aquryu brew product announcement graphic at 1080 by 1350 pixels.

Use this verified information only:
- Batch: [BATCH DATE].
- Product: [PRODUCT].
- Size: [SIZE].
- Price: [PRICE].
- Order deadline: [DEADLINE].
- Pickup or delivery: [DETAILS].
- Call to action: [ACTION].

Make the bottle the main subject. Use a small "this week's batch" series label. Use one
clear information block and one action block. Do not add decorative copy.

[PASTE SHARED BRAND BLOCK]
```

## founder-story carousel prompt

```text
Turn this true founder memory into an aquryu brew "climb stories" carousel:

[PASTE TRUE STORY]

Do not exaggerate the result. Do not claim that coffee caused academic success. Show
coffee as part of the routine and memory. Use first-person language. End with one
question that helps readers share their own deadline or project story.

Use five slides:
1. The specific moment.
2. The pressure or problem.
3. The role coffee played.
4. What Adam completed or learned.
5. The audience question.

Return exact slide copy, caption, image direction, and alt text.

[PASTE SHARED BRAND BLOCK]
```

## personal build-log prompt

Redact credentials, private data, customer data, employer data, and confidential
figures before you upload notes or screenshots.

```text
Create an Adam personal-brand post from this real work:

[PASTE NOTES, SCREENSHOTS, OR RESULT]

Adam is an AI engineer, full-stack developer, and ECE graduate. He builds practical
systems across software, electronics, AI, sales automation, marketing automation, and
content workflows. His core line is
"systems that make things lighter."

Use the fixed "build log" structure:
1. What I built.
2. Why it mattered.
3. One hard decision.
4. The current result.
5. The next test.

Create a concise caption and a five-slide version. Keep technical details accurate.
Remove credentials, customer data, employer data, and confidential figures. Do not
inflate the result. Use one relevant call to action.

[PASTE SHARED BRAND BLOCK]
```

## personal field-notes prompt

```text
Create an Adam personal-brand "field notes" post.

Observation: [OBSERVATION].
Real situation: [SITUATION].
What worked or failed: [EVIDENCE].
Principle to reuse: [PRINCIPLE].

Use this structure:
1. State the observation.
2. Explain the real situation.
3. Show what worked or failed.
4. State the reusable principle.
5. End with one discussion question.

Return a caption and one text-led graphic. Do not inflate the evidence.

[PASTE SHARED BRAND BLOCK]
```

## Pond notice prompt

```text
Create an aquryu pond Page post for the fixed "pond notice" series.

Announcement: [ANNOUNCEMENT].
Who it helps: [AUDIENCE].
Confirmed date or link: [DETAIL].
One action: [ACTION].

Write a direct announcement under 120 words. Explain the practical value. Add one
square graphic with a small "pond notice" label. Do not publish a placeholder link.

[PASTE SHARED BRAND BLOCK]
```

## Pond builder-showcase prompt

```text
Create an aquryu pond Page post for the fixed "builder showcase" series.

Builder or project: [APPROVED NAME].
Problem: [PROBLEM].
System or project: [WORK].
Result or lesson: [VERIFIED RESULT].
Permission: [CONFIRMED PERMISSION].

Use five slides: project, problem, approach, evidence, and lesson. Give credit clearly.
Do not expose private data. End with one relevant Group invitation.

[PASTE SHARED BRAND BLOCK]
```

## Pond Group thread prompt

```text
Create one Aquryu Pond Group thread.

Thread type: [MAKE IT LIGHTER, BUILD TABLE, OR SYSTEM SWAP].
Weekly theme: [THEME].

Use the matching fixed question from AQURYU-POND-STRATEGY.md. Add one short example
from Adam. Ask members for one concrete answer. Keep the post under 100 words. Do not
sell a service or Aquryu Brew.
```

## Make It Lighter worksheet prompt

```text
Create a one-page Aquryu Pond worksheet titled "make it lighter."

The worksheet must contain these fill-in sections:
1. The repetitive task.
2. The event that starts it.
3. The current steps.
4. The common failure points.
5. The time or effort it consumes.
6. One safe step to remove, combine, delegate, or automate.
7. The human review point.
8. The smallest test for this week.

Add one short instruction: "choose one task. simplify one part. test it before you
expand it."

Create an editable A4 portrait layout and a 1080 by 1350 social version. Leave generous
space for written answers. Do not advertise a service or tool.

[PASTE SHARED BRAND BLOCK]
```

## personal system-breakdown prompt

```text
Create a six-slide "system breakdown" for Adam's personal brand.

System: [SYSTEM].
User action: [VISIBLE ACTION].
Hidden workflow: [WORKFLOW].
Failure prevented: [FAILURE].
Key decision: [DECISION AND TRADE-OFF].
Reusable lesson: [LESSON].

Use this exact structure:
1. The visible result.
2. The user's action.
3. The hidden workflow.
4. The failure the system prevents.
5. The decision and trade-off.
6. The reusable lesson and one call to action.

Explain the system in plain language. Keep the evidence specific. Return the slide
copy, caption, diagram direction, and alt text.

[PASTE SHARED BRAND BLOCK]
```

## low-edit Brew video prompt

```text
Create a 20 to 30 second vertical video plan for aquryu brew.

Series: [SERIES NAME].
Topic: [TOPIC].
Goal: [GOAL].
Available footage: [LIST FOOTAGE].
Verified product details: [DETAILS].
Call to action: [ONE ACTION].

Use this fixed structure:
- 0 to 2 seconds: show the result or bottle and state the hook.
- 2 to 7 seconds: name the problem or question.
- 7 to 20 seconds: show three short visual steps or facts.
- 20 to 25 seconds: state one conclusion.
- Final seconds: show one call to action.

Return a shot list, exact text overlays, voice-over, edit notes, caption, and cover
frame. Use cuts, simple zooms, and text only. Do not require complex motion graphics.
Do not show Adam's face. Use hands, bottles, workspaces, brewing, packing, or screen
recordings.

[PASTE SHARED BRAND BLOCK]
```

## carousel-to-video prompt

```text
Convert this approved carousel into a 20-second vertical video:

[PASTE CAROUSEL]

Keep the same hook, facts, and call to action. Do not add new claims. Turn each slide
into one short scene. Recommend a background clip for each scene. Write concise text
overlays that remain readable on a phone. Add a natural voice-over and exact timing.
Use no more than six scenes.

[PASTE SHARED BRAND BLOCK]
```

## content quality check prompt

```text
Review this draft before publication:

[PASTE DRAFT]

Property: [BREW, PERSONAL, POND PAGE, OR POND GROUP].

Check these items:
1. The post matches its fixed series and funnel stage.
2. The hook is clear without false urgency.
3. Every product fact is confirmed.
4. Every claim is supportable.
5. The post has one call to action.
6. The coffee leads when the property is Brew.
7. The post shows evidence when the property is Personal.
8. The post provides community value when the property is Pond.
9. The text has no em dash.
10. The visual instructions match the aquryu brand.

Return PASS, REVISE, or NOT APPLICABLE for each item. Then provide one corrected draft.
Do not change the underlying facts.
```
