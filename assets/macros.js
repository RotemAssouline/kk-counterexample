// TeX macros of all pages, as in a LaTeX preamble: \newcommand, \renewcommand and \DeclareMathOperator.
// The editor's Macros button edits this list.
window.MACROS = String.raw`
\newcommand{\RR}{\mathbb{R}}
\newcommand{\NN}{\mathbb{N}}
\newcommand{\CC}{\mathbb{C}}
\newcommand{\EE}{\mathbb{E}}
\newcommand{\PP}{\mathbb{P}}
\newcommand{\eps}{\varepsilon}
\newcommand{\vphi}{\varphi}
\newcommand{\la}{\langle}
\newcommand{\ra}{\rangle}
\newcommand{\abs}[1]{\left|#1\right|}
\newcommand{\norm}[1]{\left\|#1\right\|}
\DeclareMathOperator{\Vol}{Vol}
\DeclareMathOperator{\Ric}{Ric}
\DeclareMathOperator{\tr}{tr}
`;

(function () {
  const s = window.MACROS.replace(/(^|[^\\])%.*$/gm, '$1'), macros = {};
  const re = /\\(?:(?:re)?newcommand|DeclareMathOperator)(\*?)\s*\{?\s*\\([A-Za-z]+)\s*\}?\s*(?:\[(\d)\])?\s*\{/g;
  let m;
  while ((m = re.exec(s))) {
    let depth = 1, i = re.lastIndex;
    for (; i < s.length && depth; i++) if (s[i] === '\\') i++; else if (s[i] === '{') depth++; else if (s[i] === '}') depth--;
    let body = s.slice(re.lastIndex, i - 1);
    if (m[0].startsWith('\\Declare')) body = '\\operatorname' + m[1] + '{' + body + '}';
    macros[m[2]] = m[3] ? [body, +m[3]] : body;
    re.lastIndex = i;
  }
  window.MathJax = {
    tex: { inlineMath: [['\\(', '\\)']], displayMath: [['\\[', '\\]']], tags: 'none', processEscapes: true, macros },
    options: { skipHtmlTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code'], ignoreHtmlClass: 'figure|ProseMirror' },
  };
})();
