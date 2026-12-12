"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationTypeEnum = void 0;
var NotificationTypeEnum;
(function (NotificationTypeEnum) {
    NotificationTypeEnum["FRIEND_REQUEST_RECEIVED"] = "friend_request_received";
    NotificationTypeEnum["FRIEND_REQUEST_ACCEPTED"] = "friend_request_accepted";
    NotificationTypeEnum["FRIEND_POST_CREATED"] = "friend_post_created";
    NotificationTypeEnum["POST_COMMENTED"] = "post_commented";
    NotificationTypeEnum["COMMENT_REPLIED"] = "comment_replied";
    NotificationTypeEnum["POST_REACTED"] = "post_reacted";
    NotificationTypeEnum["COMMENT_REACTED"] = "comment_reacted";
})(NotificationTypeEnum || (exports.NotificationTypeEnum = NotificationTypeEnum = {}));
