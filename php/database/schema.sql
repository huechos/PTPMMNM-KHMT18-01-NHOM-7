-- Create and select the application database before creating tables.
CREATE DATABASE IF NOT EXISTS `livetube`
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE `livetube`;

CREATE TABLE IF NOT EXISTS posts (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    owner_name VARCHAR(120) NULL,
    owner_id VARCHAR(120) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS comments (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    post_id BIGINT UNSIGNED NOT NULL,
    author_name VARCHAR(120) NULL,
    body TEXT NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    status ENUM('pending', 'published', 'hidden') NOT NULL DEFAULT 'pending',
    decision_source ENUM('classifier', 'moderator') NOT NULL DEFAULT 'classifier',
    classifier_label VARCHAR(32) NULL,
    classifier_score DECIMAL(5, 4) NULL,
    classifier_reason VARCHAR(1000) NULL,
    classifier_error VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_comments_idempotency_key (idempotency_key),
    KEY idx_comments_post_status_created (post_id, status, created_at),
    CONSTRAINT fk_comments_post FOREIGN KEY (post_id) REFERENCES posts (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE comments MODIFY classifier_label VARCHAR(32) NULL;

CREATE TABLE IF NOT EXISTS moderation_history (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    comment_id BIGINT UNSIGNED NOT NULL,
    previous_status ENUM('pending', 'published', 'hidden') NOT NULL,
    new_status ENUM('published', 'hidden') NOT NULL,
    moderator_id VARCHAR(128) NOT NULL,
    reason VARCHAR(1000) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_history_comment_created (comment_id, created_at),
    CONSTRAINT fk_history_comment FOREIGN KEY (comment_id) REFERENCES comments (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS moderation_settings (
    id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
    classifier_mode ENUM('default', 'qwen') NOT NULL DEFAULT 'default',
    sensitivity ENUM('strict', 'balanced', 'lenient') NOT NULL DEFAULT 'balanced',
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS comment_evaluations (
    comment_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    ground_truth_label ENUM('spam', 'not_spam') NOT NULL,
    source_name VARCHAR(255) NOT NULL,
    license VARCHAR(128) NOT NULL,
    annotator_id VARCHAR(128) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_evaluations_label (ground_truth_label),
    CONSTRAINT fk_evaluations_comment FOREIGN KEY (comment_id) REFERENCES comments (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO moderation_settings (id, classifier_mode, sensitivity)
VALUES (1, 'default', 'balanced');

CREATE TABLE IF NOT EXISTS blocked_comment_authors (
    author_name VARCHAR(120) NOT NULL PRIMARY KEY,
    moderator_id VARCHAR(120) NOT NULL,
    reason VARCHAR(1000) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
