(function() {
	'use strict';

	const css = `
button {
	cursor: pointer;
	border: 1px solid #ccc;
	background-color: #f0f0f0;
	font-size: 1rem;
	line-height: 1.4em;
	padding: 0.5em;
	min-height: 36px;
}
input[type='text'] {
	padding: 0.5em 1em;
	line-height: 1.4em;
	border: 1px solid #ccc;
}
button:hover {
	background: rgba(0,0,0,.06);
}
.wr-close {
	width: 32px;
	height: 32px;
}
.wr-dialog {
	border-radius: 10px;
	border: none;
	box-shadow: 0px 4px 12px rgba(0,0,0,.25);
	overflow: hidden;
	font-family: system-ui, 'Hiragino Kaku Gothic ProN', 'Yu Gothic', sans-serif;
	padding: 0;
	width: clamp(320px,80dvw,400px);
	height: clamp(350px,80dvh,400px);
}
.wr-dialog * {
	box-sizing: border-box;
}
.wr-dialog form {
	display: flex;
	flex-direction: column;
	height: 100%;
}
.wr-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	background: linear-gradient(135deg,#f7f7f7,#ececec);
	border-bottom: 1px solid #ddd;
}
.wr-header h2 {
	font-size: 1rem; 
	font-weight: normal;
	margin: 0;
	padding: 0.5em 1em;
}
.wr-header button {
	background-color: transparent;
	border: none;
	font-size: 1rem;
	color: #555;
	padding: 0.5em;
}
.wr-header button:hover {
	color: #000;
}
.wr-body {
	overflow-y: auto; 
	-webkit-overflow-scrolling: touch;
	width: 100%;
	height: 100%;
	padding: 0.5rem;
}
.wr-body ol {
	counter-reset: wr-li-counter;
	list-style: none;
	padding: 0;
	margin: 0;
}
.wr-body ol li {
	display: grid;
	grid-template-columns: 1.2rem 1fr;
	counter-increment: wr-li-counter;
	gap: 1rem;
	margin: 0.5em;
	padding: 0.5em;
}
.wr-body ol li::before {
	content: counter(wr-li-counter)".";
	text-align: right;
}
.wr-wrapdiv {
	display: flex;
	flex-wrap: wrap;
	gap: 1rem;
}
.wr-wrapdiv input[type='text'] {
	flex: 1 1 30%;
	min-width: 120px;
}
.wr-footer {
	display: flex;
	flex-wrap: wrap;
	justify-content: center;
	gap: 1rem;
	padding: 1rem;
	border-top: 1px solid #ddd;
	background: #fafafa;
}
.wr-footer button {
	flex: 1 1 30%;
	min-width: 150px;
}
.wr-add {
	width: 40px;
	height: 40px;
}
.wr-add, .wr-close {
	display: flex;
	justify-content: center;
	align-items: center;
}
.wr-open {
	position: fixed;
	z-index: 9999;  
	bottom: 10px;
	left: 10px;
	display: flex;
	flex-direction: column;
	justify-content: space-around;
	align-items: center;
	border: none;
	border-radius: 10px;
	padding: 8px !important;
	width: 40px !important;
	height: 40px !important;
	background: #f0f0f0;
}
.wr-open span {
	display: block;
	width: 24px;
	height: 2px;
	background-color: #333;
	border-radius: 2px;
}
`;

	const html = `
<button id='wr-open' class='wr-open'><span></span><span></span><span></span></button>
<dialog id='wr-dialog' class='wr-dialog'> 
	<form method='dialog'>
		<header class='wr-header'>
			<h2>単語変換</h2>
			<button type='submit' id='wr-close' class='wr-close' >×</button>
		</header>
		<section class='wr-body'>
			<ol id='wr-ol'></ol>
			<button type='button' id='wr-add' class='wr-add' title='変換ルールを追加'>+</button>
		</section>
		<footer class='wr-footer'>
			<button type='button' id='wr-save'>変換</button>
			<button type='button' id='wr-clear'>クリア</button>
		</footer>
	</form>
</dialog>
`;

	const STORAGE_KEY = 'wr:rules';
	// 除外対象ノード
	const IGNORE = ['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT', 'CODE', 'PRE', 'DIALOG'];

	// 変換前テキスト用マップ
	const originalMap = new WeakMap();
	// 変換ルール
	let rules = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
	// 変換キー（正規表現用）
	let regex = null;
	// DOM監視
	let observer = null;
	// shadow
	let shadow = null;

	// イベント登録
	const addEvent = () => {	
		shadow.getElementById('wr-open').addEventListener('click', () => {
			const dialog = shadow.getElementById('wr-dialog');
			if (!dialog.open) dialog.showModal();
		});
		shadow.getElementById('wr-save').addEventListener('click', () => {
			apply();
			shadow.getElementById('wr-dialog').close();
		});
		shadow.getElementById('wr-clear').addEventListener('click', () => {
			clear();
			const dialog = shadow.getElementById('wr-dialog');
			dialog.close();
		});
		shadow.getElementById('wr-add').addEventListener('click', () => {
			let ol = shadow.getElementById('wr-ol');
			createLi(ol, '', '');
		});
	};

	// li要素作成
	const createLi = (ol, savedBefore, savedAfter) => {
		const li = document.createElement('li');

		const div = document.createElement('div');
		div.className = 'wr-wrapdiv';

		const inputBefore = document.createElement('input');
		inputBefore.type = 'text';
		inputBefore.placeholder = '変換前';
		inputBefore.value = savedBefore || '';

		const inputAfter = document.createElement('input');
		inputAfter.type = 'text';
		inputAfter.placeholder = '変換後';
		inputAfter.value = savedAfter || '';

		div.appendChild(inputBefore);
		div.appendChild(inputAfter);
		li.appendChild(div);
		ol.appendChild(li);
	};

	// 要素作成
	const create = () => {
		let host = document.getElementById('wr-host');
		if (host) return;

		host = document.createElement('div');
		host.id = 'wr-host';
		document.body.append(host);

		shadow = host.attachShadow({mode: 'open'});
		shadow.innerHTML = `<style>${css}</style>` + html;

		const ol = shadow.getElementById('wr-ol');
		let count = 0;
		for (const [before, after] of Object.entries(rules)) {
			createLi(ol, before, after);
			count++;
		}
		for (; count < 4; count++) {
			createLi(ol, '', '');
		}	
	};


	// 変換適用
	const apply = () => { 
		// 変換ルール保存
		const newRules = {};
		const ol = shadow.getElementById('wr-ol');
		Array.from(ol.children).forEach(li => {
			const inputs = li.querySelectorAll('input');
			const key = inputs[0].value;
			const value = inputs[1].value;
			if (key) {
				newRules[key] = value;
			}
		});
		rules = newRules; 
		localStorage.setItem(STORAGE_KEY, JSON.stringify(rules));

		// regex更新
		const keys = Object.keys(rules).filter(k => k);
		if (keys.length === 0) return;
		keys.sort((a, b) => b.length - a.length);
		const escaped = keys.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
		regex = new RegExp(escaped.join('|'), 'g');

		// テキスト変換
		traverse(document.body, replace);

		// 監視開始
		observe();
	};

	// クリア
	const clear = () => {
		// 監視停止
		if (observer) observer.disconnect();

		// テキスト復元
		traverse(document.body, restore);

		// 変換ルール削除
		localStorage.removeItem(STORAGE_KEY);
		rules = {};
		regex = null;

		// 入力欄リセット
		const ol = shadow.getElementById('wr-ol');
		ol.innerHTML = '';
		for (let i = 0; i < 4; i++) {
			createLi(ol, '', '')
		}
	};

	// 単語置換
	const replace = (textNode) => {
		let original = originalMap.get(textNode);

		// 初回はオリジナルを保存
		if (original === undefined) {
			original = textNode.nodeValue;
			originalMap.set(textNode, original);
		}

		if (regex === null) return;

		const replaced = original.replace(regex, match => rules[match] ?? match);

		if (replaced !== textNode.nodeValue) {
			textNode.nodeValue = replaced;
		}
	};

	// 変換前のテキストに戻す
	const restore = (textNode) => {
		const original = originalMap.get(textNode);

		if (original === undefined) return;

		if (original !== textNode.nodeValue) {
			textNode.nodeValue = original;
		}
	};

	// DOM監視
	const observe = () => {
		if (observer) observer.disconnect();

		observer = new MutationObserver(mutations => {
			mutations.forEach(mutation => {
				mutation.addedNodes.forEach(node => {
					traverse(node, replace);
				});
			});
		});
		observer.observe(document.body, {childList: true, subtree: true, characterData: false});
	};

	// TreeWalkerで走査
	const traverse = (root, callback) => {
		const walker = document.createTreeWalker(
			root
			, NodeFilter.SHOW_TEXT
			, {
				acceptNode(node) {
					const parent = node.parentElement;
					
					if (IGNORE.includes(parent.nodeName)) {
						return NodeFilter.FILTER_REJECT;
					}

					if (parent.closest('[contenteditable]')) {
						return NodeFilter.FILTER_REJECT;
					}
					return NodeFilter.FILTER_ACCEPT;
				}
			}
		);

		let textNode;
		while (textNode = walker.nextNode()) {
			callback(textNode);
		}
	};

	create();
	addEvent();
})();
