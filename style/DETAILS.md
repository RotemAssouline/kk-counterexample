# Detail rules

*Second layer of `GUIDE.md` (v2.1). Draft of 2026-11-28, untested. The evidence for each rule is in `SOURCES-details.md`. A bracket [§n.m] names the rule of `GUIDE.md` that a detail rule refines. (m) marks a rule whose violations a regex or a count finds.*

## 1. Procedure
1. **Word budget per unit.** In the plan, give each unit a word budget. After writing, count the words of each unit and compare the count with its budget. Cut a unit that exceeds its budget, or change its mark in the plan. (m) [§1.2, §9]

## 2. Statements
1. **Construct, then state properties.** "Let $f(x)=\dots$. Then $f$ is an isomorphism", not "There is an isomorphism $f$ with $f(x)=\dots$" followed by statements about $f$.
2. **A definition reads as a definition.** Introduce it with "Let" or ":=". Do not word it as a derived claim ("we obtain $S=\dots$", "it holds that $S=\dots$").
3. **Nothing but the statement.** "Without loss of generality", "note that", "moreover, it follows from Theorem 1" and references to proofs stay outside the theorem environment. (m)
4. **The verb of a statement is a word** when the formula would hide it: "Then the map $\mathrm{Hom}(A,B)\otimes C\to\mathrm{Hom}(A,B\otimes C)$ is an isomorphism", not "Then $\mathrm{Hom}(A,B)\otimes C\xrightarrow{\sim}\mathrm{Hom}(A,B\otimes C)$".
5. **Variants keep the wording.** A definition or statement that varies an earlier one keeps its words and their order, changes only what differs, and says what differs. [§2.1]
6. **Merge lemmas used only together.** When Lemma A is used only in the proof of Lemma B, state one lemma. [§3.5, §3.6]
7. **Hypotheses in standard form.** Identify the kind of condition a hypothesis is, and state it as the standard condition of that kind: "$f$ is $\lambda$-convex", not the inequality that defines it. [§3.2, §4.6]
8. **Numerical facts unconditionally.** After the parameters are fixed, state each estimate that depends on them with its numerical constants, not as an implication with a hypothesis on the parameters: "$h^2<\frac{64}{37}k'(\frac{14}{25}-k')$", not "if $\alpha$ and $\beta$ satisfy (19), then $h^2<\frac{4\kappa_0}{1-\alpha}k'(2\beta-k')$".
9. **Parameter-free part apart.** Split an estimate into a statement that holds for all values of the parameters and its numerical instance, so that only the second depends on the chosen values.
10. **No titles for lemmas and theorems,** unless the text refers to the result by its title. (m) [§3.8, §7.5]

## 3. Notation
1. **Constants.** Each constant $C$ or $c$, and each bound written with $O$ or $\ll$ or $\lesssim$, comes with what it depends on ("where $C$ depends only on $n$ and $p$"), and an asymptotic bound comes with its range ("when $x\ge x_0$"). Hide a constant in such a bound only when no later step needs its value. [§2.1]
2. **Parameters fixed once.** Fix each parameter in one display, where it is chosen. No numerical value of it appears before that display. After it, write its value; do not restate the parameter or let it vary again. [§2.5]
3. **Tuned constants.** Where a tuned constant is chosen, state the constraint it satisfies as a formula: "Let $\kappa_0=2/5$. Then $4\kappa_0/(1-\alpha)=64/37$, as (20) requires." No prose on where it comes from. [Scope]
4. **No apparatus the argument does not need:** free parameters that can be given a value, and subscripts, decorations and arguments that the context determines ("$dV$", not "$dV_{[d]}$"). [§4.1, §4.2]
5. **Few indices.** No indices on generic elements: "$x,y\in X$", not "$x_i,x_j\in X$". No subscripts of subscripts. (m) [§4.1]
6. **Letters by type.** Capitals for matrices and matrix-valued maps, lowercase for scalars; $x$ real, $z$ complex, $n$ natural, $\varepsilon$ small. Use the parameter that occurs in the formulas: when $1/\alpha$ and $1/(1-\alpha)$ occur, write $s^*=1/\alpha$ and $s=1/(1-\alpha)$. [§4.3, §4.6]
7. **No easily confused letters in one passage,** such as $w$ and $\omega$, or $v$ and $\nu$, or $u$ and $\mu$. (m) [§4.8]
8. **One meaning per term.** A defined term keeps one definition throughout the text. [§4.8]
9. **Overloaded terms.** For a term with several definitions in the literature ("regular"), say which is meant, by a definition or a precise citation. [§4.7]
10. **Bland names.** When an auxiliary notion needs a name, give it a bland one: "good", "type I". [§4.7]
11. **Terms before their definition.** A term, not a symbol, may be used informally before its precise definition when a worked example is the point. The precise definition follows the example. [§4.5]
12. **Proof-local symbols stay local.** A symbol defined inside a proof is not used after the proof. When later text needs it, define it outside the proof. (m) [§4.5]
13. **A function is not its value:** "the function $x\mapsto x^2+1$", not "the function $x^2+1$".
14. **Identifications.** When several natural maps are available, name the one used: "we identify $\mathbb R^2$ with $\mathbb C$ by $(x,y)\mapsto x+iy$".
15. **No ambiguous notation:** $a/(bc)$ or $\frac{a}{bc}$, not $a/bc$. Say when you abuse notation, for example when a class is written as one of its representatives.
16. **Few decorations.** Minimize tildes, bars, hats, primes and similar marks: $u, v, w$ rather than $u, \tilde u, \bar u$. A decoration is best kept for a fixed meaning that it keeps throughout the text (the closure $\bar A$, the Fourier transform $\hat f$). Using one for "another object like this one" is sometimes the right choice, when it shows a relation the reader should see; do it with care, and not as a default.
17. **Unimportant constants get a letter.** When the precise value of a number does not matter to the argument, write a constant instead: "$\|u\|\le C\|f\|$", "for some $c>0$", "$c_4$", not "$\|u\|\le 37\|f\|$". Say what the constant depends on (3.1). Keep the actual number when it matters: when it is sharp, when a later step needs its size, or when the statement is about it (as in 2.8).

## 4. Displays
1. **No bare lists of formulas.** Two consecutive displays are joined by words: a connective or a reason ("hence", "and by (3)"). (m) [§5.3]
2. **Punctuation.** A display is part of its sentence and carries its punctuation: a comma where the sentence continues, a period where it ends. (m)
3. **One definition per display,** apart from its consequences. When one display holds several definitions, put those of different kinds on different lines: scalars on one line, matrices on the next. [§5.1]
4. **Main term first:** "$f(x)=x+O(x^2)$", not "$f(x)=O(x^2)+x$". [§4.6]
5. **The estimated quantity on the left:** "$|f(x)|\le C$", not "$C\ge|f(x)|$"; "$\|u\|_{L^2}\le\|\nabla u\|_{L^2}$" when the left side is the one being bounded.

## 5. Pointers and citations
1. **Once only.** Give each definition, identity and auxiliary argument once. Delete second copies and point to the first by its number. (m) [§3.7, §6.1]
2. **Refereed versions.** Cite the refereed version of a source when one exists, not lecture notes or a preprint. [§6.4]
3. **Reference list.** The reference list contains exactly the works cited in the text. (m) [§6.4]

## 6. Prose and typography
1. **Goal of a part.** A part of a proof may open with one clause naming its goal: "We prove (b) by contradiction." This is not a structure announcement. [§2.6]
2. **Contradiction.** The reader must see where a contradiction hypothesis begins and that a contradiction has been reached. "Suppose, for a contradiction, that …" and "…, which contradicts (4)" are one way to do this, not a requirement: when the contradiction is evident, "a contradiction" is enough.
3. **Words, not logical symbols,** in sentences: "for every $x$ there is $y$ with …", not "$\forall x\ \exists y$"; no $\Rightarrow$ or $\therefore$ in prose. (m)
4. **No sentence starts with a symbol:** "The polynomial $x^n-a$ is …", not "$x^n-a$ is …". (m)
5. **"If" takes "then":** "If $A$, then $B$ and $C$", not "If $A$, $B$, $C$". (m)
6. **No nested conditionals:** "If $p$ and $q$, then $r$", not "If $p$, then if $q$, then $r$".
7. **Quantifiers.** "Not every element of $A$ lies in $B$", not "All elements of $A$ do not lie in $B$". Prefer the singular: "Each continuous function on $K$ attains its maximum." No chain of implications whose bracketing is not evident from the words. [§2.1]
8. **A relation symbol reads as a verb.** The formula "$x\in B$" reads "$x$ is in $B$" throughout. Not "For $x\in A$, we have $x\in B$" (write "If $x\in A$, then $x\in B$"), not "every nonsquare $x<0$", not "with $k\ge0$ a constant".
9. **Type with a letter.** Refer to an object introduced in an earlier section by its type and its letter: "the vector space $V$".
10. **The "blah" test.** Replace every formula longer than a symbol by "blah": the sentence must still be grammatical. "Since blah, blah, blah" fails. [§5.3]
11. **No "we have that":** "We have $x=y$". (m)
12. **Readable left to right:** "We prove that the two conditions $A$ and $B$ imply $C$", not "We prove that $A$ and $B$ implies $C$".
13. **"That" and "which".** A restrictive clause takes "that"; "which" follows a comma or a preposition. A defining condition takes "such that", not "so that". (m)
14. **"Let $f$ be"** for an arbitrary object: "Let $f$ be a continuous function", not "Let $f$ denote a continuous function". "Denote" is for a specific object. (m)
15. **No abbreviations** in the text: "such that", "with respect to", "without loss of generality", "if and only if", not "s.t.", "w.r.t.", "wlog", "iff". (m)
16. **Small numbers as adjectives in words:** "two cases", but "Lemma 2" and "$n=2$". (m)
17. **Lead-in to a theorem or display:** a complete sentence, or a clause ending with a colon. Not "We now have the following" followed by the theorem. (m)
18. **Parentheses.** A period goes inside the parentheses only when the whole sentence is inside. (m)
19. **No scare quotes** around mathematical words. (m)
20. **Defined terms in italics** at the defining occurrence: "$f$ is *proper* when …". Occasional emphasis in italics is allowed; italic run-in labels are not (GUIDE §7.5).
21. **Section titles are dry and informative.** A title names what the section proves or constructs in standard terms ("Proof of Theorem 1", "The case $n=2$", "An upper bound for $\|u\|_{L^2}$"). Keep out of titles:
   - coined terminology and metaphors ("the budget", "the engine", "Reduction to matrix fields" where the term is not standard);
   - intuition the reader has not been given;
   - empty titles ("Step 2", "Some technicalities", "Preliminaries" for a single fact).

   The human author may rewrite titles; keep them plain. [§7.5]

## 7. Proof checking
These checks are run on the scratch work and on the text, with §9 of `GUIDE.md`.
1. **Each hypothesis is used.** List each hypothesis of each statement and the step where the proof uses it. A hypothesis with no use is deleted, or points to an error.
2. **The last step is the statement.** The proof ends by deriving exactly what was stated. When it ends with a different claim (an inequality for one chosen pair, a reduced statement), the sentence that turns it into the statement is there.
3. **Existence and uniqueness.** Each "let", "choose", "fix" or "take" with a condition needs the existence of the object, proved, cited or given by the hypotheses. "The $x$ such that …" and "the $X$ of Lemma 3" also need uniqueness, or a specific construction in Lemma 3.
4. **Local assumptions stay local.** A fact proved inside a case, or under a contradiction hypothesis or a "without loss of generality" assumption, is not used after that assumption is discharged.
5. **Cases are exhaustive.** Check that the cases of a case split cover everything. When the reader does not see this at once, give the reason in one clause. [§2.1]

## 8. Particular tasks
**Reporting on a paper.**
1. Do not call two proved theorems "equivalent". Say what holds: "each follows from the other", with the argument or its location.

## Conflicts settled by Rotem (2026-11-28)
1. **"iff"** (C11, R-Serre-16 against Krantz §2.4): banned in prose (6.15).
2. **Order of the sides** (C14, R-Knuth-18 against R-Tao-19): the estimated quantity goes on the left (4.5).
3. **Citing each use of a hypothesis** (R-Lamport93-7): no exception for write-ups for verification. GUIDE §2.1 holds, and 7.1 stays a private check.
