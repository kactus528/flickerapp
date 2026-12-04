# Insert (or replace) the Cymatic Laboratory in the app's single HTML file.
import re, sys
path = sys.argv[1]; s = open(path).read()
import os
HERE = os.path.dirname(os.path.abspath(__file__))
src = lambda f: open(os.path.join(HERE, f)).read()
def put(s, tag, anchor, content, before=True):
    s = re.sub(r'<!--CYM:%s-->.*?<!--/CYM:%s-->\n?' % (tag, tag), '', s, flags=re.S)
    block = '<!--CYM:%s-->%s<!--/CYM:%s-->\n' % (tag, content, tag)
    i = s.index(anchor)
    return s[:i] + block + s[i:] if before else s[:i + len(anchor)] + '\n' + block + s[i + len(anchor):]
s = put(s, 'css', '</style>', '<style>\n' + src('lab.css') + '</style>', before=False)
s = put(s, 'tab', '    </div>\n    <div id="homeTrain"', '\n      <button type="button" role="tab" data-hometab="lab">Lab</button>\n')
s = put(s, 'home', '    <div id="homeTrain"', '''
    <div id="homeLab" class="controls" style="padding-top:0" hidden>
      <p class="note">The Cymatic Laboratory: watch sound shape liquid, sand and air in real time, from the whole dish down to ripples the size of hills. Works on screen and in VR. No flashing unless you ask for it.</p>
      <button class="go" type="button" data-go="lab">Open the laboratory</button>
    </div>
''')
s = put(s, 'screen', '  <section class="screen" data-screen="journal"', '\n' + src('lab.html'))
js = '\n'.join(src(f) for f in ['audio.js', 'bridge.js','sync.js','mind.js','train.js', 'gl.js', 'chroma.js', 'sim.js', 'render.js', 'vis.js', 'optic.js','smoke.js', 'lab.js']) + '\nCymLab.setup();\n'
s = re.sub(r'<!--CYM:js-->.*?<!--/CYM:js-->\n?', '', s, flags=re.S)
i = s.rindex('</script>') + len('</script>')
s = s[:i] + '\n<!--CYM:js--><script>\n' + js + '</script><!--/CYM:js-->' + s[i:]
# home tab switch: show the Lab panel
old = "$('#homeTrain').hidden = tab !== 'train';"
if "$('#homeLab')" not in s: s = s.replace(old, old + " $('#homeLab').hidden = tab !== 'lab';")
open(path, 'w').write(s)
print('ok', len(s))
