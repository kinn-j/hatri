import importlib.util
import unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location("release",Path(__file__).with_name("prepare-catalogue-release.py"))
release=importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)

class ReleaseTest(unittest.TestCase):
    def test_dedup_delta_and_unapproved_images(self):
        url="https://huggingface.co/datasets/ionicam/ingredient-atlas/resolve/main/images/salt.webp"
        data={"recipes":[{"name":"A","image":"images/a.webp"}],"ingredients":[{"id":"salt","image":url},{"id":"water","image":url}],"pantryGroups":[]}
        snap="a"*64
        manifest={"snapshot":snap,"recipes":1,"ingredients":2}
        audit={"snapshot":snap,"packageIntegrity":True,"findingCounts":{"external_image":2}}
        normalized={"snapshot":snap,"sqliteVerified":True,"counts":{"catalog_v_recipes":1,"catalog_v_ingredients":2}}
        old={"recipes":[{"name":"B"}],"ingredients":[{"id":"salt","image":"old"}]}
        result=release.plan(data,manifest,audit,normalized,old)
        self.assertEqual(result["distinctExternalImages"],1)
        self.assertEqual(result["externalReferences"],2)
        self.assertEqual(result["comparison"]["recipes"]["added"],["A"])
        self.assertEqual(result["comparison"]["recipes"]["removed"],["B"])
        self.assertEqual(result["comparison"]["ingredients"]["changed"],["salt"])
        self.assertTrue(result["assets"][0]["originEligible"])
        self.assertFalse(result["assets"][0]["approvedForCopy"])
        self.assertFalse(result["activationReady"])
        data["ingredients"][0]["image"]="https://huggingface.co.evil.test/a"
        self.assertFalse(all(a["originEligible"] for a in release.plan(data,manifest,audit,normalized)["assets"]))
        with self.assertRaises(ValueError):
            release.plan(data,manifest,{**audit,"snapshot":"b"*64},normalized)
        data["ingredients"][1]["id"]="salt"
        with self.assertRaises(ValueError):
            release.plan(data,manifest,audit,normalized)

class IncrementalVariantTest(unittest.TestCase):
    def test_reuse_only_same_verified_original_and_bounded_variants(self):
        # Test the actual metadata validator without installing the image encoder.
        import ast
        source=Path(__file__).with_name("catalogue-thumbnails.py").read_text()
        function=next(n for n in ast.parse(source).body if isinstance(n,ast.FunctionDef) and n.name=="reusable_variants")
        namespace={}
        exec(compile(ast.Module(body=[function],type_ignores=[]),"catalogue-thumbnails.py","exec"),namespace)
        reusable=namespace["reusable_variants"]
        row={"path":"images/a.webp","sha256":"a"*64,"bytes":99,"key":"catalogue/sha256/"+"a"*64+".webp"}
        thumb={"sha256":"b"*64,"bytes":100,"key":"catalogue/thumb-v1/"+"b"*64+".webp"}
        detail={"sha256":"c"*64,"bytes":1000,"key":"catalogue/thumb-v1/"+"c"*64+".webp"}
        previous={row["path"]:{**row,"thumbnail":thumb,"detail":detail}}
        self.assertEqual(reusable(previous,[row]),{row["sha256"]:{**thumb,"detail":detail}})
        self.assertEqual(reusable(previous,[{**row,"sha256":"d"*64}]),{})
        self.assertEqual(reusable(previous,[{**row,"bytes":100}]),{})
        self.assertEqual(reusable({row["path"]:{**row,"thumbnail":thumb,"detail":{**detail,"bytes":184321}}},[row]),{})
        self.assertEqual(reusable({row["path"]:{**row,"thumbnail":{**thumb,"key":"private/user"},"detail":detail}},[row]),{})
        self.assertEqual(reusable({row["path"]:{**row,"thumbnail":thumb}},[row]),{})

class StudioReleaseTest(unittest.TestCase):
    def test_editor_payload_keeps_exact_measured_mapping(self):
        studio_spec=importlib.util.spec_from_file_location("studio",Path(__file__).with_name("publish-recipe-batch.py"))
        studio=importlib.util.module_from_spec(studio_spec)
        studio_spec.loader.exec_module(studio)
        draft={"name":"Test dal","nameHi":"दाल","diet":"vegetarian","categories":["Main"],"regions":["North Indian"],"pantry":["dal","ghee?"],"required":["dal"],"amounts":["1 cup dal","1 tsp ghee (optional)"],"amountsHi":["1 कप दाल","1 चम्मच घी (वैकल्पिक)"],"steps":["Cook","Serve"],"stepsHi":["पकाएं","परोसें"],"releaseMeta":{"course":"Main","region":"Everyday","groups":["Dal"],"prep":5,"cook":20,"soak":0,"serves":2,"amountIds":[["dal"],["ghee"]],"source":"test source","review":"tested-source: test"}}
        recipe=studio.admin_recipe({"recipe":draft})
        self.assertEqual([i["id"] for i in recipe["ingredients"]],["dal","ghee"])
        self.assertEqual([i["optional"] for i in recipe["ingredients"]],[False,True])
        draft["required"].append("ghee")
        with self.assertRaises(ValueError):studio.admin_recipe({"recipe":draft})

class StudioPhotoReleaseTest(unittest.TestCase):
    def setUp(self):
        spec=importlib.util.spec_from_file_location("studio",Path(__file__).with_name("publish-recipe-batch.py"))
        self.studio=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.studio)

    def test_photo_only_frozen_payload_and_runtime_preserve_all_recipe_data(self):
        s=self.studio
        original={"name":"Paneer Bhurji","image":"images/paneer-bhurji.webp","steps":["Cook"],"adminMeta":{"source":"","review":""}}
        rid="a"*64;sha="b"*64;key="admin-drafts/"+rid+"/"+sha+".webp"
        entry={"id":rid,"original":original,"recipe":{**original,"image":key},"photo":{"key":key,"sha256":sha}}
        s.verify_admin_photo_entry(entry)
        for bad in ({**entry,"recipe":{**entry["recipe"],"steps":["Change"]}},{**entry,"photo":None},{**entry,"photo":{"key":key,"sha256":"c"*64}}):
            with self.assertRaises(ValueError):s.verify_admin_photo_entry(bad)
        name=original["name"];new_image="images/paneer-bhurji-"+sha[:16]+".webp"
        old={name:{k:v for k,v in original.items() if k!="adminMeta"}}
        new={name:{**old[name],"image":new_image}};records={name:{"name":name,"groups":["Dry"]}}
        s.verify_photo_only_runtime(old,new,records,records,{name:new_image})
        with self.assertRaises(ValueError):s.verify_photo_only_runtime(old,{name:{**new[name],"steps":["Changed"]}},records,records,{name:new_image})
        with self.assertRaises(ValueError):s.verify_photo_only_runtime(old,new,records,{name:{"name":name,"groups":["Curry"]}},{name:new_image})
        previous={"name":name,"operation":"edit","recipe":{"source":"original evidence","steps":["Cook"]},"image":old[name]["image"]}
        result=s.apply_admin_photo_changes([previous],{name:new_image})
        self.assertEqual(result,[{**previous,"image":new_image}])
        self.assertEqual(result[0]["recipe"],{"source":"original evidence","steps":["Cook"]})
        self.assertEqual(s.apply_admin_photo_changes([],{name:new_image}),[{"name":name,"operation":"photo","image":new_image}])
        with self.assertRaises(ValueError):s.apply_admin_photo_changes([{"name":name,"operation":"archive"}],{name:new_image})

    def test_photo_path_collisions_and_outside_batch_are_rejected_before_decoding(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            directory=Path(tmp);path="images/replacement.webp"
            with self.assertRaisesRegex(ValueError,"Photo path already exists"):
                self.studio.validate_photo(path,directory,{path},set(),[])
            with self.assertRaisesRegex(ValueError,"Photo path already exists"):
                self.studio.validate_photo(path,directory,set(),set(),[path])
            # No new image decoder dependency in the standard-library regression job.
            with self.assertRaises(FileNotFoundError):
                self.studio.validate_photo(path,directory,set(),set(),[])

if __name__=="__main__":
    unittest.main()
