import hashlib
import importlib.util
import io
import tempfile
import unittest
import zipfile
from pathlib import Path
from PIL import Image

SPEC = importlib.util.spec_from_file_location("photo_intake", Path(__file__).resolve().parents[1] / "scripts/photo-intake.py")
intake = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(intake)

def photo(size=(400,400)):
    buffer = io.BytesIO()
    Image.new("RGB", size, (15,100,120)).save(buffer, "WEBP")
    return buffer.getvalue()

def record(data, path="images/example.webp"):
    digest = hashlib.sha256(data).hexdigest()
    return dict(path=path, bytes=len(data), sha256=digest, key="catalogue/sha256/"+digest+".webp")

def archive(rows):
    return {"format":1,"images":rows}

class PhotoIntake(unittest.TestCase):
    def test_add_only(self):
        old = record(photo(), "images/old.webp")
        new = record(photo((401,400)))
        self.assertEqual(intake.additions(archive([old]),archive([old,new])),[new])
        for rows in ([new], [old, dict(new,key="wrong")], [old,dict(old,path="images/alias.webp")], [old,dict(new,path="images/../escape.webp")], [old,new,new]):
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                intake.additions(archive([old]),archive(rows))

    def test_zip(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            data=photo()
            row=record(data)
            package=root/"package.zip"
            def write(members):
                with zipfile.ZipFile(package,"w") as z:
                    for name,value in members: z.writestr(name,value)
            write([("photos/example.webp",data)])
            intake.validate_zip(package,[row],root/"accepted")
            self.assertEqual((root/"accepted"/(row["sha256"]+".webp")).read_bytes(),data)
            for i,members in enumerate([
                [("photos/example.webp",data),("script.py",b"no")],
                [("../example.webp",data)],
                [("photos/example.webp",b"bad")],
                [("photos/example.webp",data),("photos/example.webp",data)]
            ]):
                write(members)
                with self.assertRaises(ValueError):
                    intake.validate_zip(package,[row],root/f"rejected-{i}")
            small=photo((299,400))
            write([("photos/example.webp",small)])
            with self.assertRaises(ValueError):
                intake.validate_zip(package,[record(small)],root/"small")
            fake=b"not a webp"
            write([("photos/example.webp",fake)])
            with self.assertRaises(Exception):
                intake.validate_zip(package,[record(fake)],root/"fake")

    def test_owner_and_url(self):
        event={"action":"created","repository":{"full_name":"kinn-j/hatri","owner":{"id":10}},
               "issue":{"title":"Hatri photo intake: test","user":{"id":10},"body":"HATRI-PHOTO-COMMIT: "+"a"*40},
               "comment":{"user":{"id":10},"body":"[photo.zip](https://github.com/user-attachments/files/123/photo.zip)"}}
        self.assertEqual(intake.event_details(event),("a"*40,"https://github.com/user-attachments/files/123/photo.zip"))
        event["comment"]["user"]["id"]=11
        with self.assertRaises(ValueError): intake.event_details(event)
        self.assertTrue(intake.approved_host("https://objects.githubusercontent.com/path"))
        self.assertFalse(intake.approved_host("https://github.com.evil.example/path"))
        self.assertFalse(intake.approved_host("http://github.com/path"))
        self.assertFalse(intake.approved_host("https://user@github.com/path"))

    def test_receipt(self):
        row=record(photo())
        self.assertEqual(intake.receipt_key(row),"catalogue/review-v1/"+row["sha256"]+"/example.webp.json")

if __name__ == "__main__":
    unittest.main()
