const params = new URLSearchParams(location.search);
const root = document.documentElement;
const home = document.querySelector('a');
if (params.get('theme') === 'dark') root.classList.add('dark');
if (params.get('lang') === 'zh') {
  root.lang = 'zh-CN';
  const section = document.querySelector('p');
  section.textContent = section.dataset.zh;
  document.title = section.textContent + ' · 志豪的寰宇';
  document.querySelector('h1').textContent = '敬请期待';
  document.querySelector('#message').textContent = '这一页还在准备中，欢迎过些时候再来看看。';
  home.textContent = '← 返回首页';
}
home.search = location.search;
