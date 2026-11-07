# gallery.html

The gallery page that rendered every component with example props. Read it for realistic usage of each component.

Reference only: this is the original Citadex Navy implementation, kept for its styling, motion and UI behaviour. App code is written fresh in the chosen framework from these references; do not import this file.

```html
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Citadex Navy gallery</title><link rel="stylesheet" href="citadex.css">
<style>.g-wrap{max-width:1100px;margin:0 auto;padding:var(--space-8) var(--space-4)}.g-h{margin:var(--space-9) 0 var(--space-3);font-size:.75rem;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-muted)}.g-card{margin:0 0 var(--space-4);border:1px solid var(--line);border-radius:var(--radius-xl);background:var(--bg);overflow:hidden}.g-t{margin:0;padding:var(--space-3) var(--space-4);border-bottom:1px solid var(--line);font-size:.875rem;font-weight:600}</style>
<script src="https://unpkg.com/react@18.3.1/umd/react.production.min.js"></script>
<script src="https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js"></script>
<script src="citadex.umd.js"></script></head><body><main class="g-wrap"><h1 class="cx-text-display" style="margin:0">Citadex Navy</h1>
<p style="color:var(--ink-muted);margin:var(--space-2) 0 0">Every component, rendered from this folder.</p>
<h2 class="g-h">Foundations</h2>
<section class="g-card"><h3 class="g-t">AppIcon</h3><div id="c-AppIcon" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">Avatar</h3><div id="c-Avatar" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">Badge</h3><div id="c-Badge" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">Icon</h3><div id="c-Icon" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">Kbd</h3><div id="c-Kbd" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">Tag</h3><div id="c-Tag" class="cx-demo"></div></section>
<h2 class="g-h">Actions</h2>
<section class="g-card"><h3 class="g-t">Button</h3><div id="c-Button" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">Chip</h3><div id="c-Chip" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">IconButton</h3><div id="c-IconButton" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">Menu</h3><div id="c-Menu" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">SegmentedControl</h3><div id="c-SegmentedControl" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">Tabs</h3><div id="c-Tabs" class="cx-demo"></div></section>
<h2 class="g-h">Inputs</h2>
<section class="g-card"><h3 class="g-t">Checkbox</h3><div id="c-Checkbox" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">Composer</h3><div id="c-Composer" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">Dropzone</h3><div id="c-Dropzone" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">ImagePicker</h3><div id="c-ImagePicker" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">OptionCards</h3><div id="c-OptionCards" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">RadioGroup</h3><div id="c-RadioGroup" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">ResearchBox</h3><div id="c-ResearchBox" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">SearchField</h3><div id="c-SearchField" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">Select</h3><div id="c-Select" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">Slider</h3><div id="c-Slider" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">Switch</h3><div id="c-Switch" class="cx-demo cx-demo--col cx-demo--form"></div></section>
<section class="g-card"><h3 class="g-t">TextField</h3><div id="c-TextField" class="cx-demo cx-demo--col cx-demo--form"></div></section>
<h2 class="g-h">Feedback</h2>
<section class="g-card"><h3 class="g-t">Alert</h3><div id="c-Alert" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">EmptyState</h3><div id="c-EmptyState" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">GenerationEstimate</h3><div id="c-GenerationEstimate" class="cx-demo cx-demo--col cx-demo--form"></div></section>
<section class="g-card"><h3 class="g-t">Progress</h3><div id="c-Progress" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">Skeleton</h3><div id="c-Skeleton" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">Spinner</h3><div id="c-Spinner" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">Toast</h3><div id="c-Toast" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">Tooltip</h3><div id="c-Tooltip" class="cx-demo"></div></section>
<h2 class="g-h">Overlays</h2>
<section class="g-card"><h3 class="g-t">Dialog</h3><div id="c-Dialog" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">Sheet</h3><div id="c-Sheet" class="cx-demo cx-demo--col"></div></section>
<h2 class="g-h">Layout</h2>
<section class="g-card"><h3 class="g-t">AppBar</h3><div id="c-AppBar" class=""></div></section>
<section class="g-card"><h3 class="g-t">Panel</h3><div id="c-Panel" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">PanelSection</h3><div id="c-PanelSection" class="cx-demo"></div></section>
<h2 class="g-h">Content</h2>
<section class="g-card"><h3 class="g-t">ListRow</h3><div id="c-ListRow" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">NotebookCard</h3><div id="c-NotebookCard" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">OutputRow</h3><div id="c-OutputRow" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">ProjectCard</h3><div id="c-ProjectCard" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">SourceRow</h3><div id="c-SourceRow" class="cx-demo cx-demo--col"></div></section>
<section class="g-card"><h3 class="g-t">StudioTile</h3><div id="c-StudioTile" class="cx-demo"></div></section>
<section class="g-card"><h3 class="g-t">SuggestionCard</h3><div id="c-SuggestionCard" class="cx-demo cx-demo--col"></div></section>
</main><script>
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-AppIcon')).render(h(Fr,null,
h('p',{className:'cx-label',style:{margin:0}},'Tool hues'),
h('div',{style:{display:'flex',gap:12,flexWrap:'wrap'}},[['cobalt','audio'],['berry','slides'],['teal','video'],['indigo','mind'],['brick','report'],['gold','cards'],['forest','quiz'],['amber','infographic'],['slate','table']].map(function(x){return h(F.AppIcon,{key:x[0],color:x[0],icon:x[1],label:x[0]})})),
h('p',{className:'cx-label',style:{margin:'8px 0 0'}},'Project hues'),
h('div',{style:{display:'flex',gap:12,flexWrap:'wrap'}},[['ruby','scales'],['copper','cycle'],['bronze','chart'],['moss','compass'],['pine','brain'],['ocean','goggles'],['violet','book'],['plum','search'],['wine','file'],['cocoa','home'],['none','folder']].map(function(x){return h(F.AppIcon,{key:x[0],color:'project-'+x[0],icon:x[1],label:'project-'+x[0]})}))));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Avatar')).render(h(Fr,null,h(F.Avatar,{size:'sm',initials:'QH',name:'Qazi H.'}),h(F.Avatar,{name:'Account'}),h(F.Avatar,{initials:'QH',name:'Qazi H.'}),h(F.Avatar,{size:'lg',initials:'QH',name:'Qazi H.'})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Badge')).render(h(Fr,null,h(F.Badge,{tone:'new'},'New!'),h(F.Badge,{tone:'beta'},'BETA'),h(F.Badge,{tone:'plus'},'PLUS'),h(F.Badge,null,'Draft'),h(F.Badge,{tone:'success'},'Ready'),h(F.Badge,{tone:'warning'},'Limit near'),h(F.Badge,{tone:'danger'},'Failed'),h(F.Badge,{tone:'info'},'Syncing')));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Icon')).render(h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(92px,1fr))',gap:8,width:'100%'}},F.Icon.names.map(function(n){return h('div',{key:n,style:{display:'flex',flexDirection:'column',alignItems:'center',gap:8,padding:'12px 4px',borderRadius:12,background:'var(--surface-1)',color:'var(--ink-muted)',fontSize:11}},h(F.Icon,{name:n}),n)})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Kbd')).render(h(Fr,null,h(F.Kbd,null,'Tab ↹'),h(F.Kbd,null,'Esc'),h(F.Kbd,null,'⌘K'),h(F.Kbd,null,'Enter')));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Tag')).render(h(Fr,null,h(F.Tag,null,'Research'),h(F.Tag,null,'Coursework'),h(F.Tag,null,'Reading list'),h(F.Tag,{onRemove:function(){}},'Thesis'),h(F.Tag,{onRemove:function(){}},'Due Friday')));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Button')).render(h(Fr,null,h(F.Button,{variant:'primary',icon:'plus'},'New notebook'),h(F.Button,{variant:'primary',size:'lg'},'Generate now'),h(F.Button,{icon:'plus'},'Add sources'),h(F.Button,{variant:'ghost',icon:'share'},'Share'),h(F.Button,{variant:'ghost'},'Generate later'),h(F.Button,{variant:'primary',size:'lg',loading:true},'Generating'),h(F.Button,{variant:'primary',disabled:true},'Generate now'),h(F.Button,{variant:'danger',icon:'trash'},'Delete notebook')));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Chip')).render(h(Fr,null,
h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},h(F.Chip,{icon:'plus'},'Agile HCI Basics'),h(F.Chip,{icon:'check',selected:true},'High Stakes Dilemma'),h(F.Chip,{icon:'plus'},'Practical Integration')),
h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},h(F.Chip,{shape:'pill',selected:true,count:11},'All'),h(F.Chip,{shape:'pill',count:4},'Research'),h(F.Chip,{shape:'pill',count:3},'Coursework'),h(F.Chip,{shape:'pill',count:2},'Reading list'),h(F.Chip,{shape:'add',icon:'plus'},'New tag')),
h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},h(F.Chip,{shape:'outline',icon:'upload'},'Upload files'),h(F.Chip,{shape:'outline',icon:'link'},'Websites'))));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-IconButton')).render(h(Fr,null,h(F.IconButton,{icon:'more',label:'More options'}),h(F.IconButton,{icon:'settings',label:'Settings'}),h(F.IconButton,{icon:'copy',label:'Copy summary'}),h(F.IconButton,{icon:'panel-left',label:'Collapse sources'}),h(F.IconButton,{icon:'pin',label:'Pinned',pressed:true}),h(F.IconButton,{icon:'close',label:'Close',variant:'round'})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Menu')).render(h('div',{style:{display:'flex',gap:16}},h(F.Menu,{label:'Sources',triggerLabel:'1 source',defaultOpen:true,items:[{type:'header',label:'Sources in this notebook'},{label:'3_7_HCI_Agile_Notes.md',icon:'markdown',checked:true},{label:'Iterative design.pdf',icon:'file',checked:false},{type:'separator'},{label:'Add sources',icon:'plus'},{label:'Remove from notebook',icon:'trash',danger:true}]}),h(F.Menu,{label:'Notebook options',triggerIcon:'more',items:[{label:'Rename',icon:'pencil'},{label:'Share',icon:'share'}]})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-SegmentedControl')).render(h(Fr,null,h(F.SegmentedControl,{label:'Length',defaultValue:'default',options:[{value:'short',label:'Short'},{value:'default',label:'Default'},{value:'long',label:'Long'}]}),h(F.SegmentedControl,{label:'Level of detail',defaultValue:'standard',options:[{value:'concise',label:'Concise'},{value:'standard',label:'Standard'},{value:'detailed',label:'Detailed',badge:'BETA'}]})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Tabs')).render(h(F.Tabs,{label:'Notebook filters',defaultValue:'all',items:[{value:'all',label:'All'},{value:'mine',label:'My notebooks'},{value:'discover',label:'Discover',icon:'compass'},{value:'collections',label:'Collections'}]}));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Checkbox')).render(h(F.CheckboxGroup,{label:'Options'},h(F.Checkbox,{defaultChecked:true},'Select all'),h(F.Checkbox,{defaultChecked:true},'Include images'),h(F.Checkbox,null,'Text only'),h(F.Checkbox,{disabled:true},'Unavailable option')));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Composer')).render(h(F.Composer,{meta:'1 source'}));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Dropzone')).render(h(F.Dropzone,{hint:'Supported file types: PDF, images, docs, audio, and more.'}));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-ImagePicker')).render(h(F.ImagePicker,{label:'Visual style',defaultValue:'auto',options:[{value:'auto',label:'Auto-select',color:'surface-3',art:h('span',{style:{display:'grid',placeItems:'center',height:'100%',color:'var(--ink-muted)'}},h(F.Icon,{name:'cycle',size:28}))},{value:'clay',label:'Clay',color:'#9C5A3C'},{value:'sketch',label:'Sketch note',color:'#FFFFFF'},{value:'editorial',label:'Editorial',color:'#3E3A6E'},{value:'blueprint',label:'Blueprint',color:'#244A7A'},{value:'forest',label:'Botanical',color:'#3D5A3A'}]}));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-OptionCards')).render(h(Fr,null,
h(F.OptionCards,{label:'Format',options:[{value:'deep',title:'Deep Dive',description:'A lively conversation between two hosts, unpacking and connecting topics in your sources'},{value:'brief',title:'Brief',description:'A bite-sized overview to help you grasp the core ideas from your sources quickly'},{value:'critique',title:'Critique',description:'An expert review of your sources, offering constructive feedback'},{value:'debate',title:'Debate',description:'A thoughtful debate between two hosts, illuminating different perspectives'}]}),
h(F.OptionCards,{label:'Focus',variant:'compact',options:[{value:'a',title:'How designers work one sprint ahead'},{value:'b',title:'The mechanism behind A/B testing'},{value:'c',title:'Why Agile fits low-criticality apps'}]})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-RadioGroup')).render(h(F.RadioGroup,{label:'Who can view',defaultValue:'me',options:[{value:'me',label:'Only me'},{value:'link',label:'Anyone with the link'},{value:'org',label:'Everyone in my organisation'}]}));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-ResearchBox')).render(h(F.ResearchBox,null));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-SearchField')).render(h(F.SearchField,{label:'Search notebooks'}));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Select')).render(h(F.Select,{label:'Choose language',defaultValue:'en',options:[{value:'en',label:'English'},{value:'ur',label:'اردو (Urdu)'},{value:'es',label:'Español'},{value:'fr',label:'Français'},{value:'de',label:'Deutsch'}]}));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Slider')).render(h(F.Slider,{label:'Number of questions',min:5,max:50,defaultValue:20,format:function(v){return v+' questions'}}));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Switch')).render(h(Fr,null,h(F.Switch,{label:'Review producer notes',description:'Preview and edit the producer notes before creating your video. Your draft notes will be ready in Studio in a few minutes.'}),h(F.Switch,{label:'Review slide outline',defaultChecked:true})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-TextField')).render(h(Fr,null,
h(F.TextField,{label:'What should the AI hosts focus on in this episode?',multiline:true,kbd:'Tab ↹',placeholder:'Explain the core principles of integrating HCI with rapid Agile development workflows.'}),
h(F.TextField,{label:'Describe the infographic you want to create',placeholder:'Use a blue colour theme and highlight the 3 key stats.',hint:'Guide the style, colour or focus.'}),
h(F.TextField,{label:'Website link',defaultValue:'example',error:'Enter a full link, like https://example.com'})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Alert')).render(h(Fr,null,h(F.Alert,{tone:'info',title:'Sources are syncing'},'New pages from Drive will be available in a minute.'),h(F.Alert,{tone:'success',title:'Audio Overview is ready',action:h(F.Button,{size:'sm'},'Play')},'"Agile & HCI: Deep Dive" is in Studio.'),h(F.Alert,{tone:'warning',title:'This notebook is close to its source limit',onDismiss:function(){}},'You can add 4 more sources. Remove ones you no longer need to make room.'),h(F.Alert,{tone:'danger',title:'We couldn’t read this file'},'The PDF is password-protected. Remove the password and upload it again.')));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-EmptyState')).render(h(F.EmptyState,{icon:'folder',title:'No collections yet',action:h(F.Button,{variant:'primary',icon:'plus'},'New collection')},'Group related notebooks — a course, a project, a reading list — so they travel together.'));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-GenerationEstimate')).render(h(Fr,null,h(F.GenerationEstimate,{seconds:150,secondsMax:240,tokens:18400}),h(F.GenerationEstimate,{seconds:45,tokens:3200,hint:'Longer sources take more time.'}),h(F.GenerationEstimate,{calculating:true})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Progress')).render(h(F.Progress,{value:12,max:100,label:'Sources used'}));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Skeleton')).render(h('div',{style:{display:'flex',flexDirection:'column',gap:28,width:280,padding:'22px 16px 22px 24px',borderRadius:24,background:'var(--surface-1)',border:'1px solid var(--line)'}},h(F.Skeleton,{width:46,height:46,radius:13}),h('div',{style:{display:'flex',flexDirection:'column',gap:8}},h(F.Skeleton,{width:'85%',height:16}),h(F.Skeleton,{width:'50%',height:12}))));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Spinner')).render(h(Fr,null,h(F.Spinner,{size:16}),h(F.Spinner,null),h(F.Spinner,{size:28})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Toast')).render(h(Fr,null,h(F.Toast,null,'Saved to notes'),h(F.Toast,{action:'Undo',onAction:function(){}},'Notebook moved to Collections'),h(F.Toast,{tone:'danger'},'Couldn’t generate. Try again.')));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Tooltip')).render(h('div',{style:{paddingTop:40,display:'flex',gap:16}},h(F.Tooltip,{label:'Copy summary',defaultOpen:true},h(F.IconButton,{icon:'copy',label:'Copy summary'})),h(F.Tooltip,{label:'Settings'},h(F.IconButton,{icon:'settings',label:'Settings'}))));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Dialog')).render(h(function Demo(){var s=React.useState(false);return h(Fr,null,h(F.Button,{variant:'primary',icon:'audio',onClick:function(){s[1](true)}},'Open Audio Overview'),h(F.Dialog,{open:s[0],onClose:function(){s[1](false)},width:640,title:'Customize Audio Overview',icon:'audio',color:'cobalt',footer:h(Fr,null,h(F.GenerationEstimate,{seconds:150,secondsMax:240,tokens:18400}),h('div',{className:'cx-sheet__actions'},h(F.Button,{variant:'ghost',onClick:function(){s[1](false)}},'Generate later'),h(F.Button,{variant:'primary',size:'lg'},'Generate now')))},h(F.TextField,{label:'What should the AI hosts focus on?',multiline:true,placeholder:'Explain the core principles of integrating HCI with Agile.'})))}));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Sheet')).render(h(F.Sheet,{title:'Customize Audio Overview',icon:'audio',color:'cobalt',onClose:function(){},footer:h(Fr,null,h(F.GenerationEstimate,{seconds:150,secondsMax:240,tokens:18400}),h('div',{className:'cx-sheet__actions'},h(F.Button,{variant:'ghost'},'Generate later'),h(F.Button,{variant:'primary',size:'lg'},'Generate now')))},
h(F.OptionCards,{label:'Format',options:[{value:'deep',title:'Deep Dive',description:'A lively conversation between two hosts'},{value:'brief',title:'Brief',description:'A bite-sized overview of the core ideas'}]}),
h('div',{className:'cx-row-wrap'},h(F.Select,{label:'Choose language',options:[{value:'en',label:'English'}]}),h('div',{className:'cx-field'},h('p',{className:'cx-label'},'Length'),h(F.SegmentedControl,{label:'Length',defaultValue:'default',options:[{value:'short',label:'Short'},{value:'default',label:'Default'},{value:'long',label:'Long'}]})))));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-AppBar')).render(h(F.AppBar,{tabs:h(F.Tabs,{label:'Notebook filters',items:[{value:'all',label:'All'},{value:'mine',label:'My notebooks'},{value:'discover',label:'Discover',icon:'compass'},{value:'collections',label:'Collections'}]}),search:h(F.SearchField,{label:'Search notebooks'}),end:h(Fr,null,h(F.IconButton,{icon:'settings',label:'Settings'}),h(F.Badge,{tone:'plus'},'PLUS'),h(F.Avatar,{name:'Account'}))}));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-Panel')).render(h('div',{style:{display:'flex',gap:16,alignItems:'flex-start',flexWrap:'wrap'}},
h(F.Panel,{title:'Sources',width:360,onCollapse:function(){},footer:h(F.Button,{icon:'plus'},'Add sources')},h(F.ResearchBox,null),h(F.PanelSection,{title:'2 sources',action:h(F.Button,{variant:'ghost',size:'sm'},'Select all')},h(F.CheckboxGroup,{label:'Sources'},h(F.SourceRow,{name:'3_7_HCI_Agile_Notes.md'}),h(F.SourceRow,{name:'Iterative design life cycle.pdf',icon:'file',defaultChecked:false})))),
h(F.Panel,{title:'Studio',side:'right',width:360,onCollapse:function(){}},h(F.PanelSection,{label:'Studio tools'},h(F.StudioGrid,null,h(F.StudioTile,{label:'Audio Overview',icon:'audio',color:'cobalt'}),h(F.StudioTile,{label:'Slide Deck',icon:'slides',color:'berry'}),h(F.StudioTile,{label:'Video Overview',icon:'video',color:'teal'}),h(F.StudioTile,{label:'Mind Map',icon:'mind',color:'indigo'}))),h(F.PanelSection,{title:'Outputs',action:h(F.IconButton,{icon:'sort',label:'Sort outputs'})},h('div',null,h(F.OutputRow,{title:'Agile & HCI: Deep Dive',icon:'audio',color:'cobalt',pending:true}),h(F.OutputRow,{title:'HCI & Agile Integration',meta:'8:22 · Explainer · 1 source',icon:'video',color:'teal',playable:true})))),
h(F.Panel,{title:'Studio',side:'right',collapsed:true,onExpand:function(){},rail:[{icon:'audio',label:'Audio Overview'},{icon:'slides',label:'Slide Deck'},{icon:'video',label:'Video Overview'},{icon:'mind',label:'Mind Map'}]})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-PanelSection')).render(h('div',{className:'cx-panel',style:{width:360,maxWidth:'100%'}},h('div',{className:'cx-panel__body'},
h(F.PanelSection,{title:'Notes',action:h(F.Button,{variant:'ghost',size:'sm',icon:'plus'},'Add note')},h('p',{style:{margin:0,fontSize:'.875rem',color:'var(--ink-muted)'}},'Saved answers and your own notes appear here.')),
h(F.PanelSection,{title:'Outputs',action:h(F.IconButton,{icon:'sort',label:'Sort outputs'})},h('div',null,h(F.OutputRow,{title:'HCI & Agile Integration',meta:'8:22 · Explainer · 1 source',icon:'video',color:'teal',playable:true}))))));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-ListRow')).render(h(F.List,null,h(F.ListRow,{href:'#',title:'Thirty Years of Virtual Reality Research',meta:'HCI Coursework · Oct 27, 2026 · 1 source',leading:h(F.AppIcon,{icon:'goggles',color:'project-ocean'}),trailing:h(Fr,null,h(F.Tag,null,'Research'),h(F.IconButton,{icon:'more',label:'More options'}))}),h(F.ListRow,{href:'#',title:'The Scrum Guide: The Definitive Guide',meta:'HCI Coursework · Apr 3, 2026 · 6 sources',leading:h(F.AppIcon,{icon:'cycle',color:'project-ocean'}),trailing:h(Fr,null,h(F.Tag,null,'Reading list'),h(F.IconButton,{icon:'more',label:'More options'}))}),h(F.ListRow,{href:'#',title:'Notes from the reading group',meta:'Not in a project · Mar 18, 2026 · 1 source',leading:h(F.AppIcon,{icon:'file',color:'project-none'}),trailing:h(F.IconButton,{icon:'more',label:'More options'})})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-NotebookCard')).render(h(F.CardGrid,null,h(F.NotebookCard,{title:'Integrating Agile Development and Human-Computer Interaction',meta:'Mar 18, 2026 · 1 source',icon:'cycle',color:'project-ocean'}),h(F.NotebookCard,{title:'Thirty Years of Virtual Reality Research',meta:'Oct 27, 2026 · 1 source',icon:'goggles',color:'project-ocean'}),h(F.NotebookCard,{title:'Deep Learning for Stress Recognition',meta:'Oct 21, 2026 · 9 sources',icon:'brain',color:'project-pine'})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-OutputRow')).render(h('div',{style:{width:'100%',maxWidth:400}},h(F.OutputRow,{title:'Agile & HCI: Deep Dive',icon:'audio',color:'cobalt',pending:true}),h(F.OutputRow,{title:'HCI & Agile Integration',meta:'8:22 · Explainer · 1 source · 234d ago',icon:'video',color:'teal',playable:true})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-ProjectCard')).render(h(F.CardGrid,null,h(F.ProjectCard,{href:'#',title:'HCI Coursework',count:5,updated:'today',color:'project-ocean',pattern:'tiles'}),h(F.ProjectCard,{href:'#',title:'Stress & Wearables',description:'Sensing, signal processing and models for detecting stress from wearables.',count:3,updated:'3d ago',color:'project-pine',pattern:'rings'}),h(F.ProjectCard,{href:'#',title:'Thesis — Platform Governance',count:1,updated:'Mar 18',color:'project-plum',pattern:'arches'})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-SourceRow')).render(h(F.CheckboxGroup,{label:'Sources'},h(F.SourceRow,{name:'3_7_HCI_Agile_Notes.md'}),h(F.SourceRow,{name:'Iterative design life cycle — lecture slides.pdf',icon:'file'}),h(F.SourceRow,{name:'Agile and UX: a field study',icon:'link',defaultChecked:false})));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-StudioTile')).render(h('div',{style:{width:'100%',maxWidth:400}},h(F.StudioGrid,null,h(F.StudioTile,{label:'Audio Overview',icon:'audio',color:'cobalt'}),h(F.StudioTile,{label:'Slide Deck',icon:'slides',color:'berry'}),h(F.StudioTile,{label:'Video Overview',icon:'video',color:'teal'}),h(F.StudioTile,{label:'Mind Map',icon:'mind',color:'indigo'}),h(F.StudioTile,{label:'Reports',icon:'report',color:'brick',badge:'New!'}),h(F.StudioTile,{label:'Flashcards',icon:'cards',color:'gold'}),h(F.StudioTile,{label:'Quiz',icon:'quiz',color:'forest'}),h(F.StudioTile,{label:'Infographic',icon:'infographic',color:'amber'}),h(F.StudioTile,{label:'Data Table',icon:'table',color:'slate'}))));})();
(function(){var F = window.Citadex, h = React.createElement, Fr = React.Fragment;
ReactDOM.createRoot(document.getElementById('c-SuggestionCard')).render(h(F.SuggestionGrid,null,h(F.SuggestionCard,null,'How do traditional HCI principles fit into rapid Agile development cycles?'),h(F.SuggestionCard,null,'What criteria determine whether a project is suitable for Agile methods?'),h(F.SuggestionCard,null,'How do live prototyping and A/B testing change user evaluation?')));})();
</script></body></html>
```
