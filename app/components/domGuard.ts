/**
 * Keeps React working when the browser translates the page.
 *
 * Chrome's and Safari's "Translate this page" (offered to every visitor whose
 * phone is in French or Arabic, on this English site) replace the page's text
 * nodes with their own <font> elements. React still holds the old nodes, so
 * the next time it inserts or removes text beside one of them, insertBefore
 * or removeChild throws NotFoundError and the error boundary replaces the
 * whole page. Toggling "Airport pickup" on a plan card did exactly that.
 *
 * This is the known workaround (facebook/react#11538): when the node React
 * refers to is no longer where React thinks it is, append instead of
 * inserting before it, and treat a removal as already done. Every other call
 * goes to the browser's own method unchanged.
 *
 * It must run before React, so it is an inline script at the top of the root
 * layout's <head>. Changing text is kept in its own element with one string
 * child (see PlanView's totals), so React replaces the translated text rather
 * than editing a detached node.
 */
export const DOM_GUARD_SCRIPT = `(function(){if(typeof Node!=="function"||Node.prototype.__htGuard)return;var p=Node.prototype;p.__htGuard=true;var rm=p.removeChild;p.removeChild=function(c){if(c&&c.parentNode!==this)return c;return rm.apply(this,arguments)};var ins=p.insertBefore;p.insertBefore=function(n,r){if(r&&r.parentNode!==this)return ins.call(this,n,null);return ins.apply(this,arguments)}})()`;
