import hashlib,json,pathlib,tempfile,unittest
from unittest.mock import patch
import main
from claw_design import export_design,load_design

class SelectedFontTests(unittest.TestCase):
    def test_native_variants_preserve_existing_ids_and_append_new_ids(self):
        from claw_modular import FONT_FAMILIES as layout_families
        from experiments.modular.schema import FONT_FAMILIES as schema_families
        self.assertEqual(main.FONT_FAMILIES,layout_families)
        self.assertEqual(main.FONT_FAMILIES,schema_families)
        self.assertEqual(main.FONT_FAMILIES[-5:],('chakrapetch','kanit','redhatdisplay','atkinsonhyperlegiblenext','urbanist'))
        normals=[main.native_font_variant(f,False) for f in main.FONT_FAMILIES]
        italics=[main.native_font_variant(f,True) for f in main.FONT_FAMILIES[1:]]
        self.assertEqual(normals,list(range(1,10))+list(range(19,24)))
        self.assertEqual(italics,list(range(11,19))+list(range(24,29)))
        self.assertEqual(len(set(normals+italics)),27)
        self.assertEqual(main.native_font_variant('barlow',True),1)

    def test_new_family_metric_paths_use_native_variant_ids(self):
        layout=json.loads((pathlib.Path(main.__file__).parent/'assets/modular/two-rows.json').read_text())
        metrics=[]
        def walk(node):
            if node['kind']=='metric' and node['token'] not in ('graph','graph.framegen','separator'):
                metrics.append(node)
            for child in node['children']:walk(child)
        walk(layout['root'])
        def bundled(family,italic):
            return {weight:f'/fonts/{family}-{italic}-{weight}.ttf' for weight in main.FONT_WEIGHTS[1:]} if family!='barlow' else None
        with patch.object(main,'selected_font_paths',side_effect=bundled):
            for family in main.FONT_FAMILIES[-5:]:
                metrics[0].update(fontFamily=family,fontStyle='normal')
                metrics[1].update(fontFamily=family,fontStyle='italic')
                config=main.mango_config({'modular_layout':layout,'modular_enabled':True,'sans':True},native_spacing=True)
                line=next(line for line in config.splitlines() if line.startswith('claw_metric_font_files='))
                parts=line.split('=',1)[1].split('|')
                entries=dict(zip(parts[::2],parts[1::2]))
                for italic in (False,True):
                    for i,weight in enumerate(main.FONT_WEIGHTS[1:],1):
                        self.assertEqual(entries[str(main.native_font_variant(family,italic)*5+i)],f'/fonts/{family}-{italic}-{weight}.ttf')

    def test_font_settings_legacy_and_validation(self):
        old=main.normalize({})
        self.assertEqual((old['font_family'],old['font_italic']),('barlow',False))
        for bad in ('../../etc/passwd','invalid',{}):
            self.assertEqual(main.normalize({'font_family':bad,'font_italic':True})['font_family'],'barlow')
        layout=json.loads((pathlib.Path(main.__file__).parent/'assets/modular/horizontal.json').read_text())
        for family in main.FONT_FAMILIES[1:]:
            settings=main.normalize({'modular_layout':layout,'font_family':family,'font_italic':True,'font_weight':'bold',
                                     'style_presets':{'1':{'font_family':family,'font_italic':True}}})
            self.assertEqual((settings['style_presets']['1']['font_family'],settings['style_presets']['1']['font_italic']),(family,True))
            design=load_design(json.dumps(export_design(settings)))
            self.assertEqual((design['appearance']['font_family'],design['appearance']['font_italic']),(family,True))
    def test_actual_selected_pack_and_native_paths(self):
        directory=pathlib.Path(main.__file__).parent/'assets/fonts/selected'
        if not (directory/'manifest.json').exists():self.skipTest('Selected-font assets generated in release job')
        manifest=json.loads((directory/'manifest.json').read_text())
        for family in main.FONT_FAMILIES[-5:]:
            for weight in main.FONT_WEIGHTS[1:]:
                self.assertIn('Italic',manifest['families'][family]['faces']['italic'][weight]['source'])
                self.assertNotEqual(manifest['families'][family]['faces']['normal'][weight]['sha256'],manifest['families'][family]['faces']['italic'][weight]['sha256'])
        self.assertEqual(set(manifest['families']),set(main.FONT_FAMILIES[1:]))
        with tempfile.TemporaryDirectory() as folder,patch.object(main,'BASE',pathlib.Path(folder)):
            for family in main.FONT_FAMILIES[1:]:
                entry=manifest['families'][family]
                self.assertIn(b'SIL OPEN FONT LICENSE',(directory/(family+'-OFL.txt')).read_bytes())
                for italic in (False,True):
                    style='italic' if italic else 'normal'
                    settings=main.normalize({'font_family':family,'font_italic':italic,'font_weight':'semibold'})
                    config=main.mango_config(settings,native_spacing=True)
                    faces=entry['faces'][style]
                    for weight,info in faces.items():
                        path=pathlib.Path(folder)/('ClawFont-'+info['file'])
                        self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(),info['sha256'])
                        self.assertEqual(path.stat().st_mode & 0o777,0o644)
                        self.assertIn('claw_'+weight+'_font_file='+str(path)+'\n',config)
                        if weight=='semibold':self.assertIn('font_file='+str(path)+'\n',config)
                    path=pathlib.Path(folder)/('ClawFont-'+faces['regular']['file']);path.write_bytes(b'corrupt')
                    repaired=main.selected_font_paths(family,italic)
                    self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(),faces['regular']['sha256'])
                    self.assertEqual(repaired['regular'],str(path))
