# A leg is in a hole or on a post, stored as text

An item stores where each leg is as a string: a hole (`a15`) or a post on another item (`@itemId.postId`). A separate list of connections would have been the usual choice, but this way a circuit can never disagree with itself: moving a part moves what is plugged into it, and removing it removes them too. This is also the format of saved files, so changing it means converting every saved circuit.
