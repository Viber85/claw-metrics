"""Strict reader for DevLab modular-layout v1; never changes live HUD settings."""
import json
import math

TOKENS = set(('fps.label fps.value fps.ms fps.average fps.low1 fps.game fps.generated fps.output cpu.label cpu.load cpu.temp '
              'cpu.clock cpu.power gpu.label gpu.load gpu.temp gpu.clock gpu.power gpu.junction '
              'gpu.fan gpu.voltage ram.label ram.value ram.game ram.swap vram.label vram.value '
              'vram.temp vram.clock battery.label battery.value battery.time battery.power '
              'time.value tdp.value tdp.label tdp.reading graph graph.framegen separator icon.fps icon.cpu icon.gpu icon.ram icon.vram icon.battery icon.clock icon.power icon.tdp icon.temp icon.fan icon.graph icon.speed icon.voltage icon.swap').split())
INDICATOR_TOKENS = {'indicator.' + source for source in (
    'fps.value', 'fps.ms', 'cpu.load', 'gpu.load', 'cpu.temp', 'gpu.temp',
    'gpu.junction', 'vram.temp', 'cpu.clock', 'gpu.clock', 'vram.clock',
    'cpu.power', 'gpu.power', 'tdp.reading', 'battery.power', 'ram.value',
    'vram.value', 'battery.value')}
INDICATOR_SHAPES = ('horizontal', 'vertical', 'ring', 'semicircle', 'segmented', 'radial-segments')
SEGMENTED_SHAPES = INDICATOR_SHAPES[4:]
TOKENS.update(INDICATOR_TOKENS)
CUSTOM_TOKENS = {'custom.shape', 'custom.text'}
TOKENS.update(CUSTOM_TOKENS)
ICON_TOKENS = {token for token in TOKENS if token.startswith('icon.')}
FONT_FAMILIES = ('barlow','anybody','georama','archivo','tomorrow','victormono','quantico','baijamjuree','sciencegothic','chakrapetch','kanit','redhatdisplay','atkinsonhyperlegiblenext','urbanist')
PADDING_SIDES = ('paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom')
ANCHORS = ('top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right', 'center-left', 'center-right')


def validate_layout(value):
    """Return a detached, whitelisted document or reject the whole document."""
    if not isinstance(value, dict) or value.get('schema') != 'claw-modular-layout' or type(value.get('version')) is not int or value['version'] != 1 or value.get('anchor') not in ANCHORS:
        raise ValueError('Expected modular layout v1')
    ids = set()

    def number(v, low, high):
        if type(v) not in (int, float) or not math.isfinite(v) or not low <= v <= high:
            raise ValueError('Invalid numeric layout value')
        return v

    def color(v):
        if not isinstance(v, str) or (v and (len(v) != 7 or v[0] != '#' or any(c not in '0123456789abcdefABCDEF' for c in v[1:]))):
            raise ValueError('Invalid color')
        return v

    def gradient(g):
        if not isinstance(g,dict) or g.get('type') not in ('linear','radial','angle','reflected','diamond') or g.get('interpolation') not in ('linear','smooth') or any(type(g.get(k)) is not bool for k in ('reverse','repeat','dither')):
            raise ValueError('Invalid gradient')
        def stops(items, opacity=False):
            if not isinstance(items,list) or not 2 <= len(items) <= 16: raise ValueError('Invalid gradient stop count')
            result=[]
            for item in items:
                if not isinstance(item,dict): raise ValueError('Invalid gradient stop')
                pos=number(item.get('position'),0,100)
                if result and pos<=result[-1]['position']: raise ValueError('Gradient positions must increase')
                vals={'position':pos}
                if opacity: vals['opacity']=number(item.get('opacity'),0,100)
                else:
                    c=color(item.get('color'))
                    if not c: raise ValueError('Gradient color required')
                    vals['color']=c
                if 'midpoint' in item: vals['midpoint']=number(item['midpoint'],1,99)
                result.append(vals)
            if result[0]['position']!=0 or result[-1]['position']!=100: raise ValueError('Gradient endpoints required')
            return result
        return {'type':g['type'],'colors':stops(g.get('colors')),'opacity':stops(g.get('opacity'),True),
                'angle':number(g.get('angle'),-180,360),'scale':number(g.get('scale'),1,400),
                **({'aspect':number(g['aspect'],25,400)} if 'aspect' in g else {}),
                'offsetX':number(g.get('offsetX'),-100,100),'offsetY':number(g.get('offsetY'),-100,100),
                'reverse':g['reverse'],'repeat':g['repeat'],'interpolation':g['interpolation'],'dither':g['dither']}

    def visit(v, depth):
        if len(ids) >= 96 or depth > 8 or not isinstance(v, dict):
            raise ValueError('Layout exceeds 96 nodes or 8 nesting levels')
        key = v.get('id')
        if not isinstance(key, str) or len(key) > 100 or key in ids:
            raise ValueError('Invalid or duplicate node ID')
        ids.add(key)
        if v.get('kind') not in ('group', 'metric') or not isinstance(v.get('name'), str) or len(v['name']) > 80 or type(v.get('visible')) is not bool or v.get('axis') not in ('row', 'column') or v.get('align') not in ('start', 'center', 'end') or v.get('selfAlign', 'auto') not in ('auto', 'start', 'center', 'end') or type(v.get('outline')) is not bool or not isinstance(v.get('children'), list):
            raise ValueError('Invalid node')
        if v['kind'] == 'metric' and (not isinstance(v.get('token'), str) or v['token'] not in TOKENS or v['children']):
            raise ValueError('Invalid metric')
        out = {k: v[k] for k in ('id', 'kind', 'name', 'visible', 'axis', 'align', 'outline')}
        out['selfAlign'] = v.get('selfAlign', 'auto')
        out['token'] = v['token'] if v['kind'] == 'metric' else 'fps.value'
        icon = v['kind']=='metric' and v['token'] in ICON_TOKENS
        indicator = v['kind']=='metric' and v['token'] in INDICATOR_TOKENS
        for key, low, high in (('gap', 0, 240 if v['kind'] == 'group' else 80), ('padding', 0, 80), ('scale', 50, 300), ('opacity', 0, 100), ('width', 0 if v['kind']=='metric' and v['token'] in ('graph','graph.framegen') else 1, 240 if icon else 1000), ('height', 1, 1000 if v['kind']=='metric' and v['token'] in CUSTOM_TOKENS else 240)):
            out[key] = number(v.get(key, 0) if key == 'padding' and v['kind'] == 'group' else v.get(key), low, high)
        # Legacy scalar padding remains readable; explicit X/Y padding defaults to zero.
        out['padding'] = 0
        if v['kind']=='metric' and v['token'] in CUSTOM_TOKENS:
            if 'rotation' in v: out['rotation']=number(v['rotation'],-180,180)
            if 'skew' in v: out['skew']=number(v['skew'],-45,45)
            if v['token']=='custom.shape':
                sh=v.get('shape')
                if not isinstance(sh,dict) or sh.get('kind') not in ('rectangle','rounded','ellipse','triangle','line','slanted','path') or sh.get('fill') not in ('solid','gradient','none') or type(sh.get('closed')) is not bool or not color(sh.get('endColor')):
                    raise ValueError('Invalid custom shape')
                def point(p, lo, hi):
                    if not isinstance(p,dict): raise ValueError('Invalid path point')
                    return {k:number(p.get(k),lo,hi) for k in ('x','y')}
                shape={'kind':sh['kind'],'fill':sh['fill'],'endColor':sh['endColor'],'angle':number(sh.get('angle'),-180,360),'radius':number(sh.get('radius'),0,500),'slant':number(sh.get('slant'),-45,45),'closed':sh['closed']}
                if 'cornerRadius' in sh: shape['cornerRadius']=number(sh['cornerRadius'],0,500)
                if 'lineCap' in sh:
                    if sh['lineCap'] not in ('butt','round'): raise ValueError('Invalid line cap')
                    shape['lineCap']=sh['lineCap']
                if sh['kind']=='path':
                    nodes=sh.get('nodes')
                    if not isinstance(nodes,list) or not (3 if sh['closed'] else 2)<=len(nodes)<=64: raise ValueError('Invalid path length')
                    shape['nodes']=[]
                    for n in nodes:
                        if not isinstance(n,dict) or n.get('mode') not in ('corner','smooth','symmetric'): raise ValueError('Invalid path node')
                        shape['nodes'].append({**point(n,0,1000),'mode':n['mode'],**{k:point(n[k],-2000,3000) for k in ('incoming','outgoing') if k in n}})
                out['shape']=shape
            else:
                t=v.get('customText')
                if not isinstance(t,dict) or not isinstance(t.get('content'),str) or len(t['content'].encode('utf-16-le','surrogatepass'))//2>240 or t.get('alignment') not in ('left','center','right'): raise ValueError('Invalid custom text')
                out['customText']={'content':t['content'],'size':number(t.get('size'),1,300),'spacing':number(t.get('spacing'),-5,40),'alignment':t['alignment'],'opacity':number(t.get('opacity'),0,100)}
        elif any(k in v for k in ('shape','customText','rotation','skew')): raise ValueError('Invalid custom element properties')
        text_metric=v['kind']=='metric' and v['token'] not in ('custom.shape','graph','graph.framegen','separator') and not icon and not indicator
        if 'backgroundGradient' in v:
            if v['kind']!='group': raise ValueError('Invalid group background gradient')
            out['backgroundGradient']=gradient(v['backgroundGradient'])
        if 'fillGradient' in v:
            if v['kind']!='metric' or (v['token']!='custom.shape' and not text_metric and not indicator): raise ValueError('Invalid element gradient')
            out['fillGradient']=gradient(v['fillGradient'])
        if 'textOutline' in v:
            t=v['textOutline']
            if not text_metric or not isinstance(t,dict) or not color(t.get('color')): raise ValueError('Invalid text outline')
            out['textOutline']={'color':t['color'],'width':number(t.get('width'),.25,6)}
        for key,choices in (('textWidthMode',('reserved','fit')),('textAlignment',('left','center','right'))):
            if key in v:
                if not text_metric or v['token']=='custom.text' or v[key] not in choices: raise ValueError('Invalid metric text '+key)
                out[key]=v[key]
        if 'textSize' in v:
            t=v['textSize']
            if not text_metric or not isinstance(t,dict): raise ValueError('Invalid text dimensions')
            out['textSize']={'width':number(t.get('width'),1,2000),'height':number(t.get('height'),1,2000)}
        if 'strokeGradient' in v:
            if v['kind']!='metric' or v['token']!='custom.shape': raise ValueError('Invalid stroke gradient')
            out['strokeGradient']=gradient(v['strokeGradient'])
        # Older schema readers ignore these dedicated optional graph fields.
        for key in ('graphStrokeGradient', 'graphFillGradient'):
            if key in v:
                if v['kind']!='metric' or v['token'] not in ('graph','graph.framegen'): raise ValueError('Invalid graph gradient')
                out[key]=gradient(v[key])
        if 'graphFillColor' in v:
            if v['kind']!='metric' or v['token'] not in ('graph','graph.framegen') or not color(v['graphFillColor']): raise ValueError('Invalid graph fill color')
            out['graphFillColor']=v['graphFillColor']
        if 'positionLocked' in v:
            if type(v['positionLocked']) is not bool:
                raise ValueError('Invalid position lock')
            if v['positionLocked']:
                out['positionLocked'] = True
        if 'free' in v:
            if v['kind'] != 'group' or type(v['free']) is not bool:
                raise ValueError('Invalid free layout group')
            out['free'] = v['free']
        if depth > 0:
            out.update({key:number(v[key],-2000,2000) for key in ('freeX','freeY') if key in v})
        if depth > 0:
            out.update({key:number(v[key],0,160) for key in ('paddingX', 'paddingY', *PADDING_SIDES) if key in v})
        if v['kind'] == 'metric' and v['token'] not in ('graph', 'graph.framegen', 'separator', 'tdp.value') and not icon and not indicator and 'minWidth' in v:
            out['minWidth'] = number(v['minWidth'], 0, 240)
        for key,limit in (('outlineWidth',12),('outlineOpacity',100)):
            if key in v:out[key]=number(v[key],0,limit)
        if 'outlineColor' in v:out['outlineColor']=color(v['outlineColor'])
        if depth>0 and (v['kind']=='group' or v['token']=='separator') and 'cornerRadius' in v:out['cornerRadius']=number(v['cornerRadius'],0,1000)
        if depth>0 and v['kind']=='group' and 'backgroundSkew' in v:
            out['backgroundSkew']=number(v['backgroundSkew'],-20,20)
        if v['kind']=='metric' and v['token']=='separator' and 'separatorOpacity' in v:
            out['separatorOpacity']=number(v['separatorOpacity'],0,100)
        if 'fontWeight' in v:
            if v['fontWeight'] not in ('light','regular','semibold','bold'):raise ValueError('Invalid font weight')
            out['fontWeight']=v['fontWeight']
        if 'fontFamily' in v:
            if v['kind'] != 'metric' or icon or indicator or v['token'] in ('graph','graph.framegen','separator','custom.shape') or v['fontFamily'] not in FONT_FAMILIES:
                raise ValueError('Invalid metric font family')
            out['fontFamily'] = v['fontFamily']
        if 'fontStyle' in v:
            if v['kind'] != 'metric' or icon or indicator or v['token'] in ('graph','graph.framegen','separator','custom.shape') or v['fontStyle'] not in ('normal','italic'):
                raise ValueError('Invalid metric font style')
            out['fontStyle'] = v['fontStyle']
        for field in ('iconRotation','iconFlipX','iconFlipY'):
            if field in v:
                if not (icon or (v['kind']=='metric' and v['token']=='battery.time')):
                    raise ValueError('Invalid icon orientation target')
                val = v[field]
                if (field == 'iconRotation' and (type(val) is not int or val not in (0,90,180,270))) or (field != 'iconRotation' and type(val) is not bool):
                    raise ValueError('Invalid icon orientation')
                out[field] = val
        # Presentation is persisted in the JSON document for Advanced. The existing
        # native transport deliberately ignores it and continues using global graph style.
        if 'graphPresentation' in v:
            g = v['graphPresentation']
            if (v['kind'] != 'metric' or v['token'] not in ('graph','graph.framegen') or not isinstance(g,dict)
                    or g.get('style') not in ('inherit','area','line','bars','dual','smooth','dual_layer')
                    or type(g.get('history')) is not int or g['history'] not in (30,60,120)
                    or g.get('smoothing') not in ('off','low','medium','high') or g.get('axis') not in ('auto','fixed')
                    or type(g.get('target')) is not bool or type(g.get('targetFps')) is not int
                    or g['targetFps'] not in (30,40,45,50,60,72,80,90,120,144,165,240)):
                raise ValueError('Invalid graph presentation')
            out['graphPresentation'] = {'style':g['style'],'thickness':number(g.get('thickness'),.5,3),
                'history':g['history'],'smoothing':g['smoothing'],'axis':g['axis'],'maxMs':number(g.get('maxMs'),5,1000),
                'target':g['target'],'targetFps':g['targetFps']}
            if v['token'] == 'graph.framegen' and 'maxFps' in g:
                out['graphPresentation']['maxFps'] = number(g['maxFps'],1,8000)
        if indicator:
            i = v.get('indicator')
            if not isinstance(i, dict) or i.get('shape') not in INDICATOR_SHAPES or type(i.get('rounded')) is not bool or not isinstance(i.get('thresholds'), list) or len(i['thresholds']) > 2:
                raise ValueError('Invalid indicator settings')
            low = number(i.get('min'), -1000000, 1000000)
            high = number(i.get('max'), -1000000, 1000000)
            track = color(i.get('trackColor'))
            if high <= low or not track:
                raise ValueError('Invalid indicator range or track color')
            thresholds = []
            for t in i['thresholds']:
                if not isinstance(t, dict):
                    raise ValueError('Invalid threshold')
                at = number(t.get('value'), low, high)
                tint = color(t.get('color'))
                if not tint or (thresholds and at <= thresholds[-1]['value']):
                    raise ValueError('Thresholds must increase and supply a color')
                thresholds.append({'value': at, 'color': tint})
            out['indicator'] = {'shape': i['shape'], 'min': low, 'max': high, 'rounded': i['rounded'],
                'thickness':number(i.get('thickness'),1,120), 'fillOpacity':number(i.get('fillOpacity'),0,100),
                'trackOpacity':number(i.get('trackOpacity'),0,100), 'trackColor':track, 'thresholds':thresholds}
            if 'gradient' in i:
                g = i['gradient']
                if not isinstance(g, dict) or type(g.get('reverse')) is not bool or not isinstance(g.get('colors'), list) or len(g['colors']) not in (2, 3) or not all(color(c) for c in g['colors']):
                    raise ValueError('Invalid indicator gradient')
                out['indicator']['gradient'] = {'colors': list(g['colors']), 'reverse': g['reverse']}
            if i['shape'] in SEGMENTED_SHAPES:
                count = number(i.get('segmentCount', 16), 2, 32)
                if count != int(count):
                    raise ValueError('Segment count must be an integer')
                out['indicator'].update(segmentCount=int(count), segmentGap=number(i.get('segmentGap', 2), 0, 24))
        out['color'] = color(v.get('color'))
        out['background'] = color(v.get('background'))
        out['children'] = [visit(c, depth + 1) for c in v['children']]
        return out

    root = visit(value.get('root'), 0)
    if root['kind'] != 'group':
        raise ValueError('Root must be a group')
    resolution = {}
    if 'legacyRootBackground' in value:
        if type(value['legacyRootBackground']) is not bool: raise ValueError('Invalid inherited background flag')
        if value['legacyRootBackground']: resolution['legacyRootBackground'] = True
    if 'autoScale' in value:
        if type(value['autoScale']) is not bool: raise ValueError('Invalid auto scale flag')
        resolution['autoScale'] = value['autoScale']
    if ('referenceWidth' in value) != ('referenceHeight' in value): raise ValueError('Incomplete design resolution')
    for key, minimum in (('referenceWidth', 320), ('referenceHeight', 200)):
        if key in value:
            dimension = number(value[key], minimum, 32768)
            if int(dimension) != dimension: raise ValueError('Invalid design resolution')
            resolution[key] = int(dimension)
    return {'schema': 'claw-modular-layout', 'version': 1, 'anchor': value['anchor'], **resolution,
            **{key:number(value[key],0,160) for key in ('paddingX', 'paddingY', *PADDING_SIDES) if key in value},
            'x': number(value.get('x'), 0, 2000), 'y': number(value.get('y'), -2000 if value['anchor'].startswith('center-') else 0, 2000), 'root': root}


def load_layout(text):
    if len(text.encode('utf-8')) > 1024 * 1024:
        raise ValueError('Layout exceeds 1 MiB')
    try:
        return validate_layout(json.loads(text))
    except (RecursionError, TypeError, KeyError) as error:
        raise ValueError('Malformed layout') from error


def encode_native(value):
    """Bounded native transport; no live config or shell command is generated."""
    layout = validate_layout(value)
    nodes = []
    def flatten(node):
        index = len(nodes)
        if node['kind']=='metric' and node['token'] in CUSTOM_TOKENS:
            node={**node,'token':'separator','axis':'row','background':'','color':'#000000','opacity':0,'outline':False,'separatorOpacity':0,'cornerRadius':0,'height':min(240,node['height'])}
            for k in ('fontFamily','fontStyle','fontWeight','minWidth'): node.pop(k,None)
        nodes.append((node, []))
        for child in node['children']:
            nodes[index][1].append(flatten(child))
        return index
    flatten(layout['root'])
    def numeric(value):
        return format(value, '.17g')
    indicators = any(n['token'] in INDICATOR_TOKENS for n, _ in nodes)
    segmented = any(n['token'] in INDICATOR_TOKENS and n['indicator']['shape'] in SEGMENTED_SHAPES for n, _ in nodes)
    gradients = any('gradient' in n.get('indicator', {}) for n, _ in nodes)
    icon_orientation = gradients or any(any(k in n for k in ('iconRotation','iconFlipX','iconFlipY')) for n, _ in nodes)
    resolution = icon_orientation or any(k in layout for k in ('autoScale','referenceWidth','referenceHeight'))
    mixed_style = resolution or any('fontStyle' in n for n, _ in nodes)
    mixed = mixed_style or any('fontFamily' in n for n, _ in nodes)
    skewed = mixed or any(n.get('backgroundSkew', 0) != 0 for n, _ in nodes)
    free = skewed or indicators or any(n.get('free') or 'freeX' in n or 'freeY' in n for n, _ in nodes)
    extended = free or any(key in layout for key in PADDING_SIDES) or any(
        any(key in node for key in (*PADDING_SIDES, 'minWidth')) for node, _ in nodes)
    lines = ['CLAW_MODULAR_V16' if gradients else 'CLAW_MODULAR_V15' if icon_orientation else 'CLAW_MODULAR_V14' if resolution else 'CLAW_MODULAR_V13' if mixed_style else 'CLAW_MODULAR_V12' if mixed else 'CLAW_MODULAR_V11' if skewed else 'CLAW_MODULAR_V10' if segmented else 'CLAW_MODULAR_V9' if indicators else 'CLAW_MODULAR_V8' if free else 'CLAW_MODULAR_V7' if extended else 'CLAW_MODULAR_V6', ' '.join((str(ANCHORS.index(layout['anchor'])), numeric(layout['x']), numeric(layout['y']), str(len(nodes)))), ' '.join(numeric(layout.get(key,0)) for key in ('paddingX','paddingY'))]
    if resolution: lines.append(' '.join((str(int(layout.get('autoScale',True))),str(layout.get('referenceWidth',1920)),str(layout.get('referenceHeight',1200)))))
    for index, (n, children) in enumerate(nodes):
        fields = [n['id'].encode().hex() or '-', n['token'], str(int(n['kind'] == 'group')),
                  str(int(n['visible'])), str(int(n['axis'] == 'column')),
                  str(('start', 'center', 'end').index(n['align'])),
                  str(('auto', 'start', 'center', 'end').index(n['selfAlign']))]
        fields += [numeric(n[k]) for k in ('gap', 'padding')]
        fields += [numeric(n['scale'] / 100)]
        fields += [numeric(n[k]) for k in ('width', 'height')]
        fields += [n['color'][1:] or '-', n['background'][1:] or '-', numeric(n['opacity']), str(int(n['outline'])), str(len(children))]
        fields += [numeric(n.get(key,0)) for key in ('paddingX','paddingY')]
        fields += [numeric(n.get('outlineWidth',1)), n.get('outlineColor','')[1:] or '8FB8D9', numeric(n.get('outlineOpacity',100))]
        fields += [numeric(n.get('cornerRadius',-1)), str(('', 'light', 'regular', 'semibold', 'bold').index(n.get('fontWeight','')))]
        fields += [numeric(n.get('separatorOpacity',100))]
        if extended:
            padding = layout if index == 0 else n
            fields += [numeric(padding.get(key, padding.get('paddingX' if i < 2 else 'paddingY', 0)))
                       for i, key in enumerate(PADDING_SIDES)]
            fields.append(numeric(n.get('minWidth', 0)))
        if free:
            fields += [str(int(n.get('free',False))),numeric(n.get('freeX',0)),numeric(n.get('freeY',0))]
        if skewed:
            fields.append(numeric(n.get('backgroundSkew',0)))
        if mixed:
            fields.append(str(FONT_FAMILIES.index(n['fontFamily']) + 1 if 'fontFamily' in n else 0))
        if mixed_style:
            fields.append(str(('', 'normal', 'italic').index(n.get('fontStyle',''))))
        if icon_orientation:
            fields += [str(n.get('iconRotation',0)), str(int(n.get('iconFlipX',False))), str(int(n.get('iconFlipY',False)))]
        if n['token'] in INDICATOR_TOKENS:
            i = n['indicator']
            fields += [str(INDICATOR_SHAPES.index(i['shape'])), numeric(i['min']), numeric(i['max']), numeric(i['thickness']),
                       str(int(i['rounded'])), numeric(i['fillOpacity']), numeric(i['trackOpacity']), i['trackColor'][1:], str(len(i['thresholds']))]
            for t in i['thresholds']:
                fields += [numeric(t['value']), t['color'][1:]]
            if i['shape'] in SEGMENTED_SHAPES:
                fields += [str(i['segmentCount']), numeric(i['segmentGap'])]
            if gradients:
                g = i.get('gradient', {'colors': [], 'reverse': False})
                fields += [str(len(g['colors'])), str(int(g['reverse']))] + [c[1:] for c in g['colors']]
        fields += [str(child) for child in children]
        lines.append(' '.join(fields))
    encoded = '\n'.join(lines) + '\n'
    if len(encoded.encode()) > 1024 * 1024:
        raise ValueError('Native transport exceeds 1 MiB')
    return encoded
