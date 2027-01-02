"""Generate offline assets from a pinned Google Fonts tree, using actual source italic/slant.
The variable fonts are instantiated into static TTFs for ImGui/STB. Only a
single selected family/style is installed into the game runtime on demand.
"""
import base64, concurrent.futures, hashlib, io, json, pathlib, re, urllib.parse, urllib.request
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.boundsPen import BoundsPen

ROOT=pathlib.Path(__file__).resolve().parents[1]
REVISION="d50d12f162efc7bde4ce60f64b03949c56c9f317"
FONT_DIR=ROOT/"assets/fonts/selected"
FAMILIES={
    "anybody":("Anybody",65),
    "georama":("Georama",75),
    "archivo":("Archivo",70),
    "tomorrow":("Tomorrow",None),
    "victormono":("Victor Mono",None),
    "quantico":("Quantico",None),
    "baijamjuree":("Bai Jamjuree",None),
    "sciencegothic":("Science Gothic",80),
    "chakrapetch":("Chakra Petch",None),
    "kanit":("Kanit",None),
    "redhatdisplay":("Red Hat Display",None),
    "atkinsonhyperlegiblenext":("Atkinson Hyperlegible Next",None),
    "urbanist":("Urbanist",None),
}
WEIGHTS={"light":300,"regular":400,"semibold":600,"bold":700}

def fetch(slug,name):
    path=FONT_DIR/"sources"/slug/name
    if not path.is_file():
        url=f"https://raw.githubusercontent.com/google/fonts/{REVISION}/ofl/{slug}/"+urllib.parse.quote(name)
        with urllib.request.urlopen(url,timeout=60) as response:data=response.read()
        path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
    return path.read_bytes()

def ink_metrics(font):
    cmap=font.getBestCmap();glyphs=font.getGlyphSet()
    advance=max(font["hmtx"].metrics[cmap[ord(c)]][0] for c in "0123456789")
    bounds=[];advances={};digit_bounds={}
    for c in "0123456789-":
        name=cmap[ord(c)];a=font["hmtx"].metrics[name][0];advances[c]=a
        pen=BoundsPen(glyphs);glyphs[name].draw(pen)
        if c=="-":continue
        if "glyf" in font:
            glyph=font["glyf"][name];digit_bounds[c]=[glyph.xMin,glyph.yMin,glyph.xMax,glyph.yMax]
        else:digit_bounds[c]=list(pen.bounds)
        x0,y0,x1,y1=pen.bounds;dx=(advance-a)/2;bounds.append((x0+dx,y0,x1+dx,y1))
    return dict(units=font["head"].unitsPerEm,lineUnits=font["hhea"].ascent-font["hhea"].descent,advance=advance,left=min(b[0] for b in bounds),bottom=min(b[1] for b in bounds),right=max(b[2] for b in bounds),top=max(b[3] for b in bounds),advances=advances,digitBounds=digit_bounds)

def rename_instance(font,slug,style,weight):
    # Instancing modifies a variable font. Give derived faces new internal
    # names, retaining original copyright/license records and attribution.
    family="Claw "+slug.title();sub=weight.title()+(" Italic" if style=="italic" else "")
    ps=f"Claw-{slug}-{style}-{weight}"
    for record in list(font["name"].names):
        replacement={1:family,2:sub,3:ps,4:family+" "+sub,6:ps,16:family,17:sub,18:family+" "+sub,21:family,22:sub,25:ps}.get(record.nameID)
        if replacement is not None:
            font["name"].setName(replacement,record.nameID,record.platformID,record.platEncID,record.langID)

def build_family(slug,description):
    label,width=description
    meta=fetch(slug,"METADATA.pb").decode()
    license_data=fetch(slug,"OFL.txt");assert "SIL OPEN FONT LICENSE" in license_data.decode().upper()
    path=FONT_DIR/f"{slug}-OFL.txt";path.write_bytes(license_data)
    records=[]
    for block in re.findall(r"fonts\s*\{([^}]+)\}",meta):
        entry=dict(re.findall(r'(\w+):\s*"([^"]+)"',block));entry["weight"]=int(re.search(r"weight:\s*(\d+)",block).group(1));records.append(entry)
    assert 'license: "OFL"' in meta
    result={};css={};metrics={}
    for style in ("normal","italic"):
        styles={};rules=[];ink={}
        for weight,number in WEIGHTS.items():
            actual=400 if slug=="quantico" and number<=400 else 700 if slug=="quantico" else number
            source_style="normal" if slug=="sciencegothic" else style
            record=next(r for r in records if r["style"]==source_style and ("[" in r["filename"] or r["weight"]==actual))
            source=fetch(slug,record["filename"])
            font=TTFont(io.BytesIO(source),recalcTimestamp=False)
            if "fvar" in font:
                axes={a.axisTag:(actual if a.axisTag=="wght" else width if a.axisTag=="wdth" and width else -10 if a.axisTag=="slnt" and style=="italic" else a.defaultValue) for a in font["fvar"].axes}
                font=instantiateVariableFont(font,axes,inplace=True)
                assert "fvar" not in font
                rename_instance(font,slug,style,weight);font.recalcTimestamp=False
            # Keep original static faces untouched (including RFN restrictions).
            buffer=io.BytesIO()
            if "[" in record["filename"]:font.save(buffer);ttf=buffer.getvalue()
            else:ttf=source
            filename=f"{slug}-{style}-{weight}.ttf";(FONT_DIR/filename).write_bytes(ttf)
            rendered=TTFont(io.BytesIO(ttf),recalcTimestamp=False);m=ink_metrics(rendered);ink[weight]=m
            # Browser font is a format conversion of exactly the native TTF.
            rendered.flavor="woff2";out=io.BytesIO();rendered.save(out)
            encoded=base64.b64encode(out.getvalue()).decode()
            rules.append(f'@font-face{{font-family:ClawFont-{slug}-{style};src:url(data:font/woff2;base64,{encoded}) format("woff2");font-weight:{number};font-style:normal;font-display:block;size-adjust:{m["units"]/m["lineUnits"]*100:.9f}%}}')
            styles[weight]={"file":filename,"sha256":hashlib.sha256(ttf).hexdigest(),"source":record["filename"]}
        result[style]=styles;css[style]="\n".join(rules);metrics[style]=ink
    print("Verified",slug,flush=True)
    return slug,{"name":label,"faces":result},css,metrics

def main():
    FONT_DIR.mkdir(parents=True,exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results=list(pool.map(lambda p:build_family(*p),FAMILIES.items()))
    manifest={"revision":REVISION,"families":{slug:item for slug,item,_,_ in results}}
    (FONT_DIR/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
    # Keep source downloads outside the distributable package.
    import shutil;shutil.rmtree(FONT_DIR/"sources")
    generated=ROOT/"src/modular/selected-font-assets.generated.ts"
    generated.write_text("// Generated by tools/build_font_pack.py; do not edit.\nexport const extraFontCSS:Record<string,Record<string,string>>="+json.dumps({slug:css for slug,_,css,_ in results},separators=(",",":"))+";\nexport const extraFontMetrics:Record<string,Record<string,Record<string,any>>>="+json.dumps({slug:metrics for slug,_,_,metrics in results},separators=(",",":"))+";\n")
    print("Pack bytes",sum(p.stat().st_size for p in FONT_DIR.iterdir() if p.is_file()),"web bytes",generated.stat().st_size)
if __name__=="__main__":main()
