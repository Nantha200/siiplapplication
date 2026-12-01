// Extracts ordered text blocks from a JSX file (verbatim copy, whitespace-collapsed).
const fs = require('fs');
const parser = require('@babel/parser');

const TEXT_TAGS = new Set(['h1','h2','h3','h4','h5','h6','p','li','blockquote','figcaption','th','td','button','a','label','summary']);
const collapse = s => s.replace(/\s+/g, ' ').trim();

function textOf(node) {
  if (!node) return '';
  switch (node.type) {
    case 'JSXText': return node.value;
    case 'JSXExpressionContainer': return exprText(node.expression);
    case 'JSXElement': return node.children.map(textOf).join('');
    case 'JSXFragment': return node.children.map(textOf).join('');
    default: return '';
  }
}
function exprText(e) {
  if (!e) return '';
  if (e.type === 'StringLiteral') return e.value;
  if (e.type === 'TemplateLiteral' && e.expressions.length === 0) return e.quasis.map(q => q.value.cooked).join('');
  return '';
}
function tagName(el) {
  const n = el.openingElement.name;
  return n.type === 'JSXIdentifier' ? n.name : (n.property ? n.property.name : '');
}
function attr(el, name) {
  const a = el.openingElement.attributes.find(x => x.type === 'JSXAttribute' && x.name.name === name);
  if (!a || !a.value) return undefined;
  if (a.value.type === 'StringLiteral') return a.value.value;
  if (a.value.type === 'JSXExpressionContainer') return exprText(a.value.expression) || undefined;
}

function lit(n) {
  if (!n) return undefined;
  switch (n.type) {
    case 'StringLiteral': return n.value;
    case 'NumericLiteral': return n.value;
    case 'BooleanLiteral': return n.value;
    case 'NullLiteral': return null;
    case 'TemplateLiteral': return n.expressions.length ? undefined : n.quasis.map(q => q.value.cooked).join('');
    case 'UnaryExpression': { const v = lit(n.argument); return n.operator === '-' && typeof v === 'number' ? -v : undefined; }
    case 'ArrayExpression': return n.elements.map(lit).filter(v => v !== undefined);
    case 'ObjectExpression': {
      const o = {};
      for (const p of n.properties) {
        if (p.type !== 'ObjectProperty') continue;
        const k = p.key.type === 'Identifier' ? p.key.name : p.key.value;
        const v = lit(p.value);
        if (v !== undefined) o[k] = v;
      }
      return o;
    }
  }
  return undefined;
}

module.exports = function extract(file, withData) {
  const src = fs.readFileSync(file, 'utf8').replace(/\r/g, '');
  const ast = parser.parse(src, { sourceType: 'module', plugins: ['jsx'] });
  const blocks = [];
  const data = {};
  (function collect(n) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(collect);
    if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.init &&
        (n.init.type === 'ArrayExpression' || n.init.type === 'ObjectExpression')) {
      const v = lit(n.init);
      if (v !== undefined && JSON.stringify(v).length > 2 && !(n.id.name in data)) data[n.id.name] = v;
    }
    for (const k of Object.keys(n)) { if (k !== 'loc') collect(n[k]); }
  })(ast.program);
  function walk(n) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (n.type === 'JSXExpressionContainer' && n.expression && n.expression.type === 'CallExpression') {
      const c = n.expression.callee;
      if (c.type === 'MemberExpression' && c.property.name === 'map' && c.object.type === 'Identifier' && data[c.object.name]) {
        blocks.push({ t: 'data', name: c.object.name });
      } else if (c.type === 'MemberExpression' && c.property.name === 'map' && c.object.type === 'ArrayExpression') {
        const v = lit(c.object);
        if (v && v.length) blocks.push({ t: 'list', items: v });
      }
    }
    if (n.type === 'JSXElement') {
      const t = tagName(n);
      if (t === 'Section' && attr(n, 'title')) {
        blocks.push({ t: 'h2', text: attr(n, 'title') });
        n.children.forEach(walk);
        return;
      }
      if (t === 'img') {
        const s = attr(n, 'src');
        blocks.push({ t: 'img', src: s || '', alt: attr(n, 'alt') || '' });
        return;
      }
      if (TEXT_TAGS.has(t)) {
        const hasBlockChild = n.children.some(c => c.type === 'JSXElement' && TEXT_TAGS.has(tagName(c)) && !['a','button'].includes(tagName(c)));
        if (!hasBlockChild) {
          const text = collapse(textOf(n));
          if (text) blocks.push({ t, text });
          return;
        }
      }
    }
    for (const k of Object.keys(n)) {
      if (k === 'loc' || k === 'type' || k === 'start' || k === 'end') continue;
      walk(n[k]);
    }
  }
  walk(ast.program);
  return withData ? { blocks, data } : blocks;
};
if (require.main === module) {
  const out = module.exports(process.argv[2], true);
  console.log(JSON.stringify(out, null, 1));
}
