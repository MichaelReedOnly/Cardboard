export function createBrandLink() {
  const link = document.createElement('a');
  link.href = '/';
  link.className = 'brand';
  link.setAttribute('aria-label', 'Cardboard home');

  const logo = document.createElement('img');
  logo.className = 'brand-logo';
  logo.src = '/src/cardboard-logo.svg';
  logo.width = 32;
  logo.height = 32;
  logo.alt = '';
  link.append(logo);
  return link;
}
