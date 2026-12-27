import main


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def login(client, login_id, password):
    return client.post("/auth/login", json={"login_id": login_id, "password": password})


def test_push_public_key_requires_server_configuration(client, monkeypatch):
    monkeypatch.delenv("VAPID_PUBLIC_KEY", raising=False)
    assert client.get("/push/public-key").status_code == 503
    monkeypatch.setenv("VAPID_PUBLIC_KEY", "test-public-vapid-key")
    response = client.get("/push/public-key")
    assert response.status_code == 200
    assert response.json() == {"public_key": "test-public-vapid-key"}


def test_push_subscription_requires_authentication(client):
    payload = {"endpoint": "https://push.example.test/subscription/parent-1",
               "keys": {"p256dh": "test-p256dh-key", "auth": "test-auth-key"}}
    assert client.post("/push/subscribe", json=payload).status_code == 401


def test_parent_can_subscribe_update_and_unsubscribe_push_endpoint(client):
    token = login(client, "test_parent", "Test-Parent-Password-123!").json()["access_token"]
    headers = auth(token)
    payload = {"endpoint": "https://push.example.test/subscription/parent-1",
               "keys": {"p256dh": "first-p256dh", "auth": "first-auth"}}
    created = client.post("/push/subscribe", headers=headers, json=payload)
    assert created.status_code == 201, created.text
    assert created.json() == {"subscribed": True}
    updated_payload = {**payload, "keys": {"p256dh": "updated-p256dh", "auth": "updated-auth"}}
    updated = client.post("/push/subscribe", headers=headers, json=updated_payload)
    assert updated.status_code == 201, updated.text
    with main.SessionLocal() as db:
        row = db.query(main.PushSubscription).filter_by(endpoint=payload["endpoint"]).one()
        assert row.user_id == 2
        assert row.p256dh == "updated-p256dh"
        assert row.auth == "updated-auth"
    removed = client.request("DELETE", "/push/subscribe", headers=headers, json=payload)
    assert removed.status_code == 200, removed.text
    with main.SessionLocal() as db:
        assert db.query(main.PushSubscription).filter_by(endpoint=payload["endpoint"]).count() == 0


def test_teacher_cannot_subscribe_or_unsubscribe_push(client):
    token = login(client, "test_teacher", "Test-Teacher-Password-123!").json()["access_token"]
    headers = auth(token)
    payload = {"endpoint": "https://push.example.test/subscription/teacher-1",
               "keys": {"p256dh": "test-p256dh-key", "auth": "test-auth-key"}}
    assert client.post("/push/subscribe", headers=headers, json=payload).status_code == 403
    assert client.request("DELETE", "/push/subscribe", headers=headers, json=payload).status_code == 200


def test_push_subscription_rejects_non_https_endpoint(client):
    token = login(client, "test_parent", "Test-Parent-Password-123!").json()["access_token"]
    response = client.post("/push/subscribe", headers=auth(token), json={
        "endpoint": "http://push.example.test/subscription/parent-1",
        "keys": {"p256dh": "test-p256dh-key", "auth": "test-auth-key"},
    })
    assert response.status_code == 422
