# Mathematical wiki

Static HTML pages with MathJax. The user edits the pages in the browser through `edit.py` (see `README.md`); agents edit the
same HTML files directly. There is no other source.

## Before writing mathematics

Read `style/GUIDE.md` and `style/WIKI.md`; `style/DETAILS.md` explains the guide, and `style/STYLE.md` describes the
user's own voice. Where they disagree: this file, then `WIKI.md`, then `GUIDE.md` and `DETAILS.md`, then `STYLE.md`.

## Working on the pages

- The user is in charge of the prose. Change what was asked and nothing else; keep the user's wording around it.
- The user may have a page open in the editor. Read a file again right before editing it, make small edits, and save once.
  The editor loads your version by itself, or asks the user if there are unsaved changes.
- When the user says "this", "here" or "the highlighted part", read `scratch/selection.md`: it holds what is highlighted in the
  browser, with its page and lines. If there is no such file, nothing is highlighted.
- After every edit run `python scripts/number.py`, and fix what it reports. `--check` only reports.
- Numbers are automatic: never write or change one by hand. Write `?` for a new one.
- Ids are permanent, descriptive, and contain no numbers: `theorem-`, `lemma-`, …, `eq-`, `fig-`, `fn-`. In
  conversation and commit messages, refer to a result by its id.
- A new page needs an entry in `assets/site.js`, whose order is that of the menu and of the numbering.
- Macros go in `assets/macros.js`. Use the existing ones; add one only for notation that recurs.
- Drafts, computations and derivations that are not for the reader go in `scratch/`, which git ignores.
- Look at the page in a browser after a change that is more than text.
- Commit only when asked, with a very short message.

## Page format

The editor writes exactly this format. HTML it does not know, such as an interactive figure with its script, is kept as it is
and shown as a block; prefer the forms below.

```html
<h1 id="page-id">Title</h1>
<p>Text before the first section.</p>
<details class="sec" open><summary><h3 id="section-id">Section</h3></summary>
<div class="callout callout-theorem" id="theorem-name"><div class="callout-title">Theorem ? (Name)</div>
<p>Let \(x\in\RR\). Then
<span id="eq-name"></span><span class="math">\[
	x^2\ge0.\tag{?}
\]</span></p>
</div>
<details class="proof"><summary>Proof.</summary>
<p>By <a href="#eq-name">(?)</a> and <a href="other.html#lemma-name">Lemma ?</a>. \(\square\)</p>
</details>
<h4 id="subsection-id">Subsection</h4>
<p>Text with a footnote.<sup class="fn"><a href="#fn-name" id="fnref-name">?</a></sup></p>
<details class="fig" id="fig-name" open><summary><b>Figure ?</b> Caption.</summary>
<div class="figure"><img src="images/name.png" alt="" style="width:60%"></div>
</details>
<div class="legend-wrap"><table class="legend">
<tbody>
<tr><td>\(x\)</td><td>a number</td></tr>
</tbody>
</table></div>
</details>
<section class="footnotes"><ol>
<li id="fn-name">Text. <a href="#fnref-name" class="fnback">↩</a></li>
</ol></section>
```

- Kinds of statements: Theorem, Lemma, Proposition, Corollary, Definition, Conjecture, Remark, Example. They share one
  sequence of numbers; equations and figures have their own. A title without a number, such as `Remark`, is not numbered.
- A display belongs to the paragraph that it interrupts: no `</p>` before it. An unnumbered display has no `\tag`.
- In HTML, `<`, `>` and `&` in TeX are written `&lt;`, `&gt;` and `&amp;` (an `&` followed by a space is fine).
- Inside a display, refer to an equation by `\href{page.html#eq-name}{(?)}`; in running text that should not be a link, by
  `<span class="ref" data-ref="#eq-name">(?)</span>`.
- Do not wrap text at a fixed width: one paragraph is one line, apart from its displays.
