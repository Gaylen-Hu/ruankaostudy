-- 架构师研习所 数据库结构（MySQL 8，utf8mb4）
-- 服务启动时会自动执行（CREATE ... IF NOT EXISTS），也可手动：npm run db:init

CREATE TABLE IF NOT EXISTS users (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username        VARCHAR(32)  NOT NULL,
  password_hash   VARCHAR(255) NOT NULL,
  nickname        VARCHAR(64)  NOT NULL DEFAULT '',
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_login_at   DATETIME(3)  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户账号';

-- 作答记录：只增不改；uid 由客户端生成，重复上传自动忽略
CREATE TABLE IF NOT EXISTS attempts (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id           BIGINT UNSIGNED NOT NULL,
  uid               VARCHAR(80)  NOT NULL,
  question_id       VARCHAR(128) NOT NULL,
  chapter_id        SMALLINT     NULL,
  topic_id          VARCHAR(64)  NULL,
  source_type       VARCHAR(8)   NULL,
  term              VARCHAR(64)  NULL,
  answer            VARCHAR(8)   NOT NULL DEFAULT '',
  correct_answer    VARCHAR(8)   NOT NULL DEFAULT '',
  correct           TINYINT(1)   NOT NULL DEFAULT 0,
  mode              VARCHAR(16)  NULL,
  duration_ms       INT UNSIGNED NOT NULL DEFAULT 0,
  answered_at       DATETIME(3)  NOT NULL,
  extra             JSON         NULL,
  server_created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_attempts_user_uid (user_id, uid),
  KEY idx_attempts_user_topic (user_id, topic_id),
  KEY idx_attempts_user_server_time (user_id, server_created_at),
  KEY idx_attempts_question (question_id),
  CONSTRAINT fk_attempts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='选择题作答记录';

-- 其余学习记录：学习计划、主题学完、闪卡回忆、错因、收藏、草稿、模考成绩等
CREATE TABLE IF NOT EXISTS learning_records (
  user_id           BIGINT UNSIGNED NOT NULL,
  record_key        VARCHAR(191) NOT NULL,
  kind              VARCHAR(40)  NOT NULL,
  target_id         VARCHAR(191) NULL,
  payload           JSON         NULL,
  deleted           TINYINT(1)   NOT NULL DEFAULT 0,
  client_updated_at DATETIME(3)  NOT NULL,
  server_updated_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, record_key),
  KEY idx_records_user_server_time (user_id, server_updated_at),
  KEY idx_records_user_kind (user_id, kind),
  CONSTRAINT fk_records_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='学习记录（键值+JSON）';

-- 模考成绩：从 learning_records 中的 exam-result 派生，便于统计趋势
CREATE TABLE IF NOT EXISTS exam_results (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id       BIGINT UNSIGNED NOT NULL,
  record_key    VARCHAR(191) NOT NULL,
  title         VARCHAR(128) NOT NULL DEFAULT '',
  term          VARCHAR(64)  NOT NULL DEFAULT '',
  score         SMALLINT     NOT NULL DEFAULT 0,
  correct       SMALLINT     NOT NULL DEFAULT 0,
  total         SMALLINT     NOT NULL DEFAULT 0,
  duration_sec  INT UNSIGNED NOT NULL DEFAULT 0,
  taken_at      DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_exam_user_key (user_id, record_key),
  KEY idx_exam_user_time (user_id, taken_at),
  CONSTRAINT fk_exam_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='模考成绩';
