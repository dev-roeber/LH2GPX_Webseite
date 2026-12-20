from tempfile import TemporaryDirectory
from pathlib import Path
from region import terrain, roofs, rasterio, np, Image
from rasterio.transform import from_origin

with TemporaryDirectory() as tmp:
    root = Path(tmp)
    tif = root/"test.tif"
    with rasterio.open(tif, "w", driver="GTiff", width=800, height=800, count=1, dtype="float32",
                       crs="EPSG:3857", transform=from_origin(0,800,1,1)) as ds:
        ds.write(np.full((800,800), 123.5, dtype="float32"), 1)
    names = terrain(tif, root)
    assert Image.open(root/f"dgm-{names[0]}.png").getpixel((0,0)) == (128,123,128)
    city = root/"city.gml"
    def surface(kind, points):
        return f"<{kind}><Polygon><exterior><LinearRing><posList>{points}</posList></LinearRing></exterior></Polygon></{kind}>"
    city.write_text('<Building xmlns="urn:test">'+
        surface("GroundSurface", "0 0 0 10 0 0 10 10 0 0 0 0")+
        surface("RoofSurface", "0 0 4 10 0 8 10 10 8 0 10 4 0 0 4")+"</Building>")
    layers = list(roofs(city, "EPSG:3857"))
    assert len(layers) == 8 and layers[-1]["properties"]["render_height"] == 8
    assert layers[0]["geometry"] != layers[-1]["geometry"]
    print("Terrain encoding and roof contours passed")
