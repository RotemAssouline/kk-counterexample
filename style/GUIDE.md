# Presenting mathematical arguments to human readers

*Guide for AI writers, version 2.1 (2026-11-28, untested). The evidence for each rule is in `SOURCES-v2.md`. Micro-rules are in `DETAILS.md`.*

**Scope.** This guide is for presenting to a human an argument that has already been proved and verified, by you or by another agent: a proof, a write-up for verification, an answer to a question, a report on a paper. The input is a raw argument, most often a badly written LaTeX draft, sometimes notes, a transcript or a Lean proof; the task is to turn it into a well-structured, concise text that a human can read, check and possibly rewrite. Finding and verifying the mathematics come before; if the input is not fully verified, verify it first or flag what is not. Motivation, history and informal explanation are the human author's job: they appear only as single clauses, where the argument needs them. Delete any paragraph that states and proves nothing and that the next step does not need.

**The standard is stricter than that of good human writing.** A reader can trust an expert's "clearly"; they cannot trust an AI's. So every assertion must be exact, every fact used must be findable, and nothing may be waved through.

## 1. Process: write, then revise in rounds
A good presentation is not written in one pass. Plan on a first draft and at least two or three rounds of revision, each
rereading the whole text with one focus, until the text is well structured, concise and intelligible.

1. **Start from the complete argument.** Have the whole verified argument in scratch space: every step, every hypothesis check, every degenerate case. What you are handed as verified counts as scratch work; fill in what it leaves implicit. Do not keep the input's order, notation, labels or wording because they are there (§2.5): a draft gives the content, not the presentation. The same holds for a Lean proof, if there is one: do not follow its tactic order, its auxiliary lemmas or its names. The text is a selection from the scratch work.
2. **Plan the units.** List each definition, statement, proof and step, and mark it:
   - **decisive**: an idea or computation the reader could not supply alone, or a definition later units depend on;
   - **routine**: checkable by the reader;
   - **standard**: known to the reader.

   A decisive unit gets full detail. 
   A routine unit should be omitted if the reader sees it at once, given a single clause if the reader can verify it easily, or included in later sections or an appendix if it requires tedious work.
   A standard fact gets its name or a precise citation, not a proof.
3. **Find the crux.** Mark units decisive with these tests, not by impression:
   - **Hypotheses:** for each hypothesis, find the step that fails without it. A step that would go through for a false variant of the statement is routine.
   - **Choices:** applying a standard tool (Cauchy–Schwarz, dominated convergence, compactness, an induction) is routine. Choosing what to apply it to is decisive: the auxiliary function, the decomposition, the test object, the parameter.
   - **Loss:** in an estimate, the step where sharpness is lost, or where the final constant or exponent is fixed, is decisive.
   - **Failed attempts:** a step where your own scratch work failed or needed a second attempt is decisive.
   - **Deletion:** a step the reader could rebuild in a minute from what precedes is routine.

   Then state the crux in one sentence. If you cannot, the scratch work is not finished.
4. **First draft: structure.** Write the text following §2–§8, with the effort on structure: the statements (§3), the order (§2.5), the units and their length, what is displayed (§5). Do not polish sentences yet.
5. **Revision round: selection and length.** A first draft is too long. Expect to remove a large part of it, and go through it with these questions:
   - **Wordiness.** Can a passage say the same in fewer words, or be deleted, without losing clarity? Do not cut a step the reader needs, a word that fixes a quantifier, or a display that makes a computation readable (§5.2).
   - **Is this standard?** A result that looks standard probably appears in the literature. Stop and look it up:
     - if you have web access, search for it, and cite only a source you have opened, at a precise location;
     - otherwise, check your memory, and cite only a reference you are sure of, with its location (§6.4).

     If you find it, state it and cite it instead of proving it. If you find nothing, keep the proof and flag the result for the reader as one that looks classical or standard, so that a reference can be found. Never invent a citation.
   - **Routine steps.** A routine step is never waved through. It may be outsourced to a citation. Its proof may be replaced by a one-clause hint only if your scratch work has verified the step completely, with no doubt left. This is a dangerous step: when in doubt, keep the proof.
   - **Is it essential?** Delete every detail that the main result does not need: side results, extra cases, generality the application does not use, remarks. Citations are not pruned: several sources for one fact, a "see also" or a modern reformulation may stay. A verification of a cited result may stay for completeness if the text says so ("we include its verification"). Do not both sketch and cite a fact without saying which one the reader relies on. A shorter text is more useful than a longer one, as a 17-page paper is more publishable than a 50-page one.
   - **Is there a shorter argument?** For each long proof of a step, look for a shorter or more classical argument, or for a citation that replaces it.
6. **Revision round: precision and pointers.** Reread every assertion and every fact used against §2 and §6: quantifiers, reasons where needed and none where not, a precise pointer for every fact, nothing waved through, every repair flagged.
7. **Revision round: notation, displays and prose.** Reread against §4, §5 and §7: one meaning per letter and as few letters as possible, the decisive computations displayed, formulas instead of descriptions, short plain sentences. Aim at a text that is elegant as well as correct: where a step reads awkwardly, look for a better formulation, not a longer one.

   Each round ends with the text rewritten, not annotated. Repeat a round if it changed much; stop when a full reread changes little.
8. **Independent check.** If another agent can be asked, give the text to a reader who did not write it, with §9 and this guide; two readers are better, keeping the comments both make. Revise once from the comments, declining any that conflict with another rule. Otherwise check with §9 yourself, then fix and check again.

## 2. Rules for every text
1. **Precise assertions.** State each claim with its quantifiers and hypotheses. Never write "clearly", "obviously", "trivially", "just", "it is easy to see", or "by a similar argument".
   - A step the reader sees at once, or checks with a short routine computation from what is on the page, gets no reason and no display. Give a reason only where the reader would otherwise have to find an idea, recall a fact from elsewhere, or notice a case that is easy to miss. Requests for more detail are the commonest over-correction: before adding a derivation, ask whether a reader in the field would need it.
   - A step that needs a reason gets it in one clause, usually before the step: "Since $f\ge0$, …". A reason may also follow in a sentence opened by "Indeed", if this is not done often.
   - A variant of an earlier proof consists of the changes only: "As in the proof of Lemma 2, with (7) in place of (5)."
   - "Hence", "thus" and "so" mean that the claim follows from the preceding sentence or display. If it follows from something else, name it.
2. **A precise pointer for every fact used** (§6).
3. **Displays carry the decisive mathematics; no inline chains** (§5).
4. **The idea of a nontrivial proof.** If the decisive move is not evident from the first display, state it in one sentence, in mathematical terms, before the proof or where the move is made.
   - Do not restate the conclusion.
   - Do not evaluate the move ("key", "heart", "elegant").
   - Do not use a fixed formula.

   Then shorten the proof: the sentence replaces words.
5. **Order for the reader, top-down.** Dependency order is not reading order.
   - State the goal first, then its reduction, then the pieces.
   - Introduce each object where its role is visible, not before.
   - Place an auxiliary lemma just before its first use, not in a block up front.
   - State a bound or identity at the step that uses it, not in advance. A general fact with a meaning of its own may go in a preliminaries section.
   - Do not mirror the order, labels or wording of your input, and do not refer to an input the reader has not seen.
6. **No structure announcements** ("We proceed in three steps"). The one exception: one sentence naming the stages, at the start of a long proof or section, when they are not apparent.
7. **Keep every hedge, attribution and citation of your sources.** "Hardly anything beyond X" must not become "only X". Make no framing claim (what is new, simpler, stronger, avoided) that the source does not make or that you have not checked.
8. **Repairs are flagged.** If a standard argument or a cited source needs a repair (a missing hypothesis, an uncovered case), say so in one clause at that point. Never repair or omit silently.
9. **Unproved facts are marked.** A fact that is neither proved nor cited is marked as not proved here.

## 3. Statements: theorems, lemmas, definitions
1. **Primary objects.** State each result in the objects the reader already has: the data of the problem and earlier results. Abbreviations and auxiliary quantities that only the proof uses are defined in the proof, or after the statement. Do not stack definitions inside definitions to make a statement short. Exception: a new name that removes a lot of clutter.
2. **State it in the form in which it is used.**
   - Write a formula in its shortest form: common factors collected, one object instead of a family, a matrix, set or variational form where that is shorter.
   - Define an object by the relation that later steps use, not by a formula for computing it. "Define $A$ by $\nabla^2\varphi=T'(A)$", not "$A=(T')^{-1}(\nabla^2\varphi)$". "Let $y$ be the unique solution of $\langle b_j,y\rangle=c_j$, $j\in J$", not "$y=B_J^{-1}c$".
   - State an auxiliary result so that its application needs no reformulation of the conclusion and no awkward check of a hypothesis.
3. **No lemma of cryptic shape.** A lemma whose hypotheses are about auxiliary objects that do not appear in its conclusion is either restated as a fact about its own objects, or turned into a display inside the proof that uses it.
4. **Generality.**
   - If a general result can be stated and proved with little extra effort, state the general result.
   - If a less general result that suffices saves a lot of room, state that one, and add a remark that something more general holds.
5. **When a step becomes a lemma.** Promote a step to a lemma when it is used twice, or when it has a meaning of its own. Otherwise it stays in the proof.
6. **A lemma states only what later steps use.** Delete clauses of a statement that nothing uses.
7. **What not to prove.**
   - Do not prove side remarks that nothing later uses.
   - A fact you were given without proof gets a statement, and at most a clause naming the method.
   - If several cases are covered by one argument, give the argument once.
   - A degenerate case gets one clause, unless it needs an idea.
8. **Theorem environments** are for statements the reader must study, not for routine facts.

## 4. Notation
1. **As few new letters as possible.**
   - No letter for an object used once or twice: write the object.
   - Conversely, an expression that recurs, or that has a meaning of its own, gets a name, defined once.
   - Do not invent names to group terms that have no meaning together.
2. **Work with the primary objects.** Do not give a new letter to something obtained from a named object by a standard operation: its inverse, its derivative, a restriction, a composition with a fixed map. Write $f^{-1}$, $f'$, $f|_U$. Exception: a new letter that removes a lot of clutter.
3. **Similar objects get similar letters.** Elements of $A,B,C$ are $a,b,c$. Parallel quantities get parallel notation ($a_1x_1+a_2x_2$, not $ax_1+bx_2$).
4. **No generic notation.** Do not introduce general symbols ($\Psi$, $\mathcal{F}$, "the operator $T$") for a role that a specific object fills.
5. **Define each symbol at its first use,** inside the proof if only that proof uses it. Do not use a notation paragraph or glossary for symbols the reader meets later.
6. **Standard notation.** Use the notation standard in the field, and that of a source you cite. Name standard objects by their symbols, not by descriptive phrases: "$\ell^1$" and "$\ell^\infty$", not "the sum norm" and "the maximum norm".
7. **Terms.** Define every non-standard term, and every sign or normalization convention. Do not coin words or use metaphors for mathematical objects or steps ("budget", "paid for", "tight"). Terminology introduced locally is used very sparingly.
8. **One meaning per letter, one letter per object.** Before finishing, list every letter you use with its meaning or meanings. Include letters taken from your input or from a standard statement. Rename any letter that has two meanings the reader could confuse: in the same scope, or while the first meaning is still in use. A letter reused for a different object in a separate, closed part of the argument is fine.

## 5. Displays, numbering, chains
1. **What to display:**
   - the statement being proved;
   - each decisive computation, estimate or chain of relations;
   - each definition that later steps use;
   - each new symbol the reader must recognize later;
   - any formula the reader will look back at, or that would crowd its sentence.

   Displays give the page air and let the reader find a formula again. When in doubt, display. Keep inline only short facts that the sentence uses once ("$x>0$", "$n\ge 2$").
2. **Too few displays is the more common fault.** A sentence whose formulas carry the argument becomes a display. An inline formula longer than about half a line is a candidate for one. Paragraphs of prose with formulas threaded through them, and no display, are what to look for. Padding comes from the other direction only when a display holds something trivial, such as a single short condition or a restatement of a hypothesis.
3. **No inline chains.** Never put two formulas next to each other with only a comma or a space between them: write "$x>0$ and $y<1$", not "$x>0$, $y<1$". Do not write "…, so $x=y$ with $z\ge0$, and $w<1$; hence …". Write one claim per sentence, with its reason before it, and introduce each consequence with a verb ("hence", "we obtain"), not with ", so $x$" or "with $y$". A computation of more than one step is a display. Exception: a list of hypotheses on parameters in a statement or at the start of a proof may be joined by commas ("Fix $p\in\mathbb R$, $0<\alpha<1$, and …").
4. **Number only displays that are referred to later,** and refer to them by number (`\eqref`; in Markdown with MathJax, `\tag{n}\label{n}`). Never refer to a display by its position ("above", "the last display", "the formula below").
5. **Chains of (in)equalities.**
   - Give the reasons before or after the chain, not in prose between its relations.
   - In a long chain whose steps have different reasons that cannot be stated that way, put the equation number of each reason over its relation sign ($\overset{(12)}{=}$).
   - Put only equation numbers there. A reason like "Lemma 3" goes before or after the chain.
6. **No display wider than the page,** and no display that cannot be read at a glance. Break it, or name a recurring part (§4.1).
7. **Test the balance without rendering.** You do not see the rendered page, so check the source:
   - an inline formula longer than about 40 characters of LaTeX is a display candidate. In human papers fewer than 1 in 20 inline formulas is that long;
   - an inline formula of more than about 25 characters that contains a fraction, a sum or integral with limits, a matrix, or two relation signs is a display candidate;
   - a paragraph with more than about 3 characters of inline LaTeX per prose word is crowded. Typical human paragraphs have 1 to 1.5;
   - a paragraph of 80 or more words with no display, containing such a candidate, is probably missing a display;
   - a display of a few characters that nothing refers to probably belongs inline.

   A flag asks for a look, not for a change. If a script runner is available, `scripts/balance.py` applies these tests.

## 6. Pointers, citations, hypotheses
1. **Every fact used has a precise pointer:**
   - a number: "by Lemma 3", "by (12)";
   - the name of a theorem standard for the reader: "by dominated convergence";
   - a citation with its location: "[Folland, Thm 3.8]";
   - or the fact itself, stated: "since $K=(K^\circ)^\circ$".

   A standard result needs only its name, even when it is also part of the reader's background: "by the Weierstrass approximation theorem", "by the classification of compact 1-manifolds". A named result that is not standard for the reader needs a citation or a numbered pointer, even when the reader has seen it: not "by Brown's corollary to Sard's theorem" alone.
2. **Forbidden pointers:**
   - "the lemma", "the theorem";
   - "recall that …" without a source;
   - "a known argument", "a standard argument" without a citation;
   - "as in the previous case", "as in the definition", "as before";
   - "above", "below", "the last expression".
3. **Do not spell out an evident application.** "By Lemma 3" is enough when the substitution is evident. Do not write "by Lemma 3 with $x$ replaced by $y$ and $\varepsilon=1/2$" unless the substitution is the point.
4. **Citations.** Give a precise location: theorem number, section or page. A source you add from memory needs a full reference you are sure of; otherwise leave it out. Never invent a citation.
5. **Hypotheses.** A non-standard result the argument depends on is stated in full, in the text's notation, with a precise citation. When you quote or point to a theorem, state all its hypotheses, including in forward references ("Theorem 3.1 generalizes this to any smooth function on a compact manifold"). When you use a property of a proof's construction rather than of its statement, say so.
6. **No forward references** to results the reader has not reached, except a one-clause pointer that a deferred fact is proved later, with its number.

## 7. Prose
1. **Short, plain, declarative sentences,** one claim per sentence where possible.
2. **Relations as formulas, not words.** Write "$\mathbb P(A)\le\mathbb P(B)\le\mathbb P(C)$", not "the probability in the left-hand side of (1) lies between the corresponding probabilities". Likewise write the value as a formula, not "the left side equals $4\gamma$", and name a quantity by its formula, not by its position in another formula: "$\lambda_t(x)$", not "the first entry" or "the argument of the logarithm in (3)".
3. **No evaluative words** ("beautiful", "remarkable", "crucially", "elegant", "surprisingly", "key").
4. **No rhetorical questions,** and no sentence summarizing what was just shown.
5. **Proofs are paragraphs of prose.** Inside a short section or a proof, use no headings, no bold or italic run-in titles, no "Step 1" (unless the proof is long and later text refers to its steps), and no bullet lists.
6. **No interpretations that the argument does not use:** geometric readings, analogies, "this shows that …" asides. The human author adds them if wanted.
7. **Prefer statements of what holds to instructions.** An imperative that introduces an object or an assumption is always fine: "Let", "Fix", "Choose", "Define", "Write", "Set", "Suppose", "Consider". An occasional instruction-type opener for a step ("Expand the square", "Apply Proposition 3.9(b) to $\nu$") is acceptable. Avoid a proof that is a run of them, which reads as a recipe and hides what each step establishes: there, write "Expanding the square gives (4)" and "By Proposition 3.9(b) applied to $\nu$, …".

## 8. Particular tasks
**Answering a question.**
- Give the answer or the obstruction first, then the argument.
- No headings in a short answer.

**Rewriting a passage from a longer text.** Keep the symbols, results and references the passage takes from the rest of the text. A term the passage uses without definition and the reader cannot guess ("defining box", "initial face") gets a one-clause gloss if the passage lets you give one, and is otherwise flagged once as defined elsewhere, with its number if known.

**Reporting on a paper.**
- Keep the paper's hedges and attributions. Do not upgrade "we expect" or "conditionally on" into a claim.
- Cite the paper's own numbering for every result you describe ("[Paper, Thm 1.2]").
- When you describe the structure of a proof you are not giving, one sentence may name its stages. Do not add evaluation ("ingenious", "the technical heart").

## 9. Check before handing over
- **Pruning:** every result that looks standard has been looked up and is cited or proved; every hint that replaces a proof rests on a complete verification in the scratch work; nothing remains that the main result does not need.
- **Budget:** no routine unit is longer than the shortest decisive unit. The decisive units get the larger share of the words. Delete any sentence you added that can go without loss.
- **Crux:** a reader who has not seen your plan, given only the text, names the same crux as your sentence in §1.3. If it names another step, rewrite.
- **Precision:** none of the forbidden words in §2.1, and every assertion has its quantifiers.
- **Pointers:** every fact used has a pointer of a kind listed in §6.1; none of the forms in §6.2 occur.
- **Displays:** every decisive computation is displayed, and no routine fact is. Per 1000 words, at most about 2 inline chains of the form ", so $x$". About 2.5 characters of inline LaTeX per prose word is a typical upper limit.
- **Statements:** in primary objects; in the form used; no hypothesis about objects absent from the conclusion.
- **Notation:** the letter list has no letter with two meanings, no letter used once or twice, and no new letter for a function's inverse or derivative.
- **Hypotheses:** every quoted theorem has all its hypotheses, and every non-standard result used is stated in full.
- **Formulas:** no two formulas separated only by a comma or space.
- **Terms:** every non-standard term is defined, and none is coined.
- **Status:** every fact used is proved, cited or marked as not proved here.
- **Steps:** no proof reads as a run of instructions (§7.7).
- **Sources:** every hedge and citation from the input is still there, and every repair is flagged.
