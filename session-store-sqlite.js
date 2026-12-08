const session = require('express-session');

const DEFAULT_TTL = 1000 * 60 * 60 * 4;

class SQLiteSessionStore extends session.Store {
  constructor(db) {
    super();
    this.db = db;
    this.read = db.prepare('SELECT sess, expires FROM sesiones WHERE sid = ?');
    this.write = db.prepare(`
      INSERT INTO sesiones (sid, sess, expires) VALUES (?, ?, ?)
      ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expires = excluded.expires
    `);
    this.updateExpiry = db.prepare('UPDATE sesiones SET expires = ? WHERE sid = ?');
    this.remove = db.prepare('DELETE FROM sesiones WHERE sid = ?');
    this.removeExpired = db.prepare('DELETE FROM sesiones WHERE expires <= ?');
  }

  expiry(sess) {
    const expires = sess?.cookie?.expires ? new Date(sess.cookie.expires).getTime() : NaN;
    return Number.isFinite(expires) ? expires : Date.now() + DEFAULT_TTL;
  }

  get(sid, callback) {
    try {
      const row = this.read.get(sid);
      if (!row) return callback(null, null);
      if (row.expires <= Date.now()) {
        this.remove.run(sid);
        return callback(null, null);
      }
      callback(null, JSON.parse(row.sess));
    } catch (error) {
      callback(error);
    }
  }

  set(sid, sess, callback = () => {}) {
    try {
      this.write.run(sid, JSON.stringify(sess), this.expiry(sess));
      this.removeExpired.run(Date.now());
      callback(null);
    } catch (error) {
      callback(error);
    }
  }

  touch(sid, sess, callback = () => {}) {
    try {
      this.updateExpiry.run(this.expiry(sess), sid);
      callback(null);
    } catch (error) {
      callback(error);
    }
  }

  destroy(sid, callback = () => {}) {
    try {
      this.remove.run(sid);
      callback(null);
    } catch (error) {
      callback(error);
    }
  }
}

module.exports = SQLiteSessionStore;
