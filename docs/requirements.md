# Social-App - Brain storming

## presigned-url S3:

- Front End send req to BE
- BE (generate link) send res
- FE requests with attachment to S3 with url
- S3 requests to DB to update user with profile picture path

## top topics

- singleton design pattern
- Dependency Injection
- use AI agent to plan and create todo list and implement it

## technologies

- express.js
- typeScript
- mongoDB/mongoose
- websocket/socket.io
- graphQL
- redis
- docker
- firebase

## plan

### phase 1:

- start project
- user
- authentication
- post
- comment
- reactions

### phase 2:

- share post
- friend requests [accept-decline]
- block users
- websocket/socket.io
- messages
- chatting

### phase 3:

- notification (firebase)
- graphQL
- socket io
- docker

=======================================

* todo: 
- [x] FCM tokens FE
- [x] store FCM tokens into DB
- [x] refactor login to get FCM token from FE
- [x] review posts/refactor
- [x] implement comments

=======================================

- add friend request [sadd]
- block users [srem]
- review and test comments [refactor]
- add reactions
- comment on private posts
- get posts only from friends