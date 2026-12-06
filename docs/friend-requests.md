# Friend Request Table:

- design: {
  senderId, receiverId, createdAt
}

- store user requests that are yet to be approved/declined by the other user.
- get all requests for a user.

- if approved:
  - remove request from table.
  - add the users to friend list table.
    - can block user -> add to blacklist table.
    - can unfriend the user.
- if declined:
  - remove request from table.
    - can block user -> add to blacklist table.


## Blacklist Table:
- store all blocked users. -> `{userId, blockedUserId, createdAt}` -> 1 directional



## Friends List Table:

- store all friends of a user. ->`[{userId, friendId, createdAt}, {userId(reversed), friendId(reversed), createdAt}] ` -> 2 directional (both become friends with each others when someone accepts request)
