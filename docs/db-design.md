# DB Design

## User

- id
- userName
- email
- password
- phoneNumber
- gender
- provider
- createdAt
- updatedAt
- isDeleted
- isPrivateProfile

## Post

- id
- content
- userId
- attachments string[]
- commentsCount
- reactionsCount
- allowComments (boolean)
- createdAt
- updatedAt
- isDeleted

## Comment/Reply

- id
- content
- userId
- postId
- parentId (If reply on another comment)
- reactionsCount
- createdAt
- updatedAt

## Reaction

- id
- userId
- refId [postId,commentId]
- onModel ["Post", "Comment"]
- type ENUM('Like', 'Love', 'Care', 'Angry')
- createdAt
- updatedAt

# Notification

- id
- sender_id
- recipient_id
- type
- target_id
- is_read
- created_at