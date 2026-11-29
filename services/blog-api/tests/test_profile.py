import io

from PIL import Image

from tests.conftest import login_headers


def image_bytes(fmt="PNG", size=(900, 600), color=(200, 30, 90)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format=fmt)
    return buf.getvalue()


def test_update_name_and_bio(client):
    headers = login_headers(client, "smriti")
    res = client.patch(
        "/api/users/me", json={"name": "  Smriti S  ", "bio": "I write about travel."}, headers=headers
    )
    assert res.status_code == 200
    assert res.json()["name"] == "Smriti S"
    assert res.json()["bio"] == "I write about travel."

    # Only the fields sent change; an empty bio clears it.
    res = client.patch("/api/users/me", json={"bio": ""}, headers=headers)
    assert res.json()["bio"] is None
    assert res.json()["name"] == "Smriti S"


def test_profile_validation(client):
    headers = login_headers(client, "smriti")
    assert client.patch("/api/users/me", json={"bio": "x" * 501}, headers=headers).status_code == 422
    assert client.patch("/api/users/me", json={"name": "   "}, headers=headers).status_code == 422
    assert client.patch("/api/users/me", json={"bio": "hi"}).status_code == 401


def test_upload_photo_is_cropped_resized_and_served(client):
    headers = login_headers(client, "smriti")
    res = client.put(
        "/api/users/me/photo", content=image_bytes("PNG"), headers={**headers, "Content-Type": "image/png"}
    )
    assert res.status_code == 200, res.text
    photo_url = res.json()["photo_url"]
    assert photo_url.startswith(f"/api/users/{res.json()['id']}/photo?v=")

    served = client.get(photo_url)
    assert served.status_code == 200
    assert served.headers["content-type"] == "image/jpeg"
    assert "immutable" in served.headers["cache-control"]
    img = Image.open(io.BytesIO(served.content))
    assert img.format == "JPEG" and img.size == (400, 400)


def test_photo_shows_on_blog_author(client):
    headers = login_headers(client, "smriti")
    client.put("/api/users/me/photo", content=image_bytes("JPEG"), headers=headers)
    client.post("/api/blogs", json={"title": "t", "body": "b"}, headers=headers)
    author = client.get("/api/blogs").json()[0]["author"]
    assert author["photo_url"]
    assert "email" not in author


def test_replace_and_delete_photo(client):
    headers = login_headers(client, "smriti")
    client.put("/api/users/me/photo", content=image_bytes("PNG"), headers=headers)
    res = client.put("/api/users/me/photo", content=image_bytes("WEBP", color=(0, 0, 0)), headers=headers)
    assert res.status_code == 200
    user_id = res.json()["id"]

    res = client.delete("/api/users/me/photo", headers=headers)
    assert res.status_code == 200 and res.json()["photo_url"] is None
    assert client.get(f"/api/users/{user_id}/photo").status_code == 404


def test_rejects_non_images_and_empty_uploads(client):
    headers = login_headers(client, "smriti")
    bad = client.put("/api/users/me/photo", content=b"<script>alert(1)</script>", headers=headers)
    assert bad.status_code == 422
    assert client.put("/api/users/me/photo", content=b"", headers=headers).status_code == 422
    # BMP is a real image format, but not one we accept.
    buf = io.BytesIO()
    Image.new("RGB", (10, 10)).save(buf, format="BMP")
    assert client.put("/api/users/me/photo", content=buf.getvalue(), headers=headers).status_code == 422


def test_rejects_oversized_upload(client, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "photo_max_upload_bytes", 1000)
    headers = login_headers(client, "smriti")
    res = client.put("/api/users/me/photo", content=image_bytes("PNG", size=(800, 800)), headers=headers)
    assert res.status_code == 413


def test_photo_upload_requires_login(client):
    assert client.put("/api/users/me/photo", content=image_bytes()).status_code == 401
